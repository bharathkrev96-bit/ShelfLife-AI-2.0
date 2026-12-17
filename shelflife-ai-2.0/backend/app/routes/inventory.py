"""Smart inventory routes with server-side search, filtering and sorting."""
from __future__ import annotations

import uuid
from datetime import date, datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import FoodBatch, User
from ..schemas import BatchCreate, BatchUpdate
from ..services.expiry_engine import evaluate_risk
from ..services.presenters import audit, notify, serialize_batch
from ..services.rules import CATEGORY_RULES
from .deps import get_current_user, require_roles

router = APIRouter(prefix="/batches", tags=["Smart Inventory"])

SORT_OPTIONS = ("expiry_asc", "expiry_desc", "risk_desc", "newest")


def _permission_error() -> HTTPException:
    return HTTPException(status_code=403, detail="Only the batch owner, a food business, a retailer or an administrator can change batches.")


def _assert_can_manage(batch: FoodBatch, user: User) -> None:
    if user.role == "admin":
        return
    if user.role in {"business", "retailer"} and batch.created_by == user.id:
        return
    raise _permission_error()


def _get_batch_or_404(db: Session, batch_id: int) -> FoodBatch:
    batch = db.get(FoodBatch, batch_id)
    if batch is None:
        raise HTTPException(status_code=404, detail="Food batch not found.")
    return batch


def _pending_approval(batch: FoodBatch):
    pending = [a for a in batch.approvals if a.status in {"Pending", "Inspection Requested"}]
    return sorted(pending, key=lambda a: (a.created_at, a.id or 0))[-1] if pending else None


def _validate_dates(received, expiry) -> None:
    if expiry < received:
        raise HTTPException(status_code=422, detail="Expiry date cannot be before the received date.")


@router.get("", summary="List, search, filter and sort food batches")
def list_batches(
    search: str | None = Query(default=None, max_length=100),
    category: str | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    risk_level: Literal["Low", "Medium", "High", "Critical"] | None = Query(default=None),
    sort: Literal["expiry_asc", "expiry_desc", "risk_desc", "newest"] = "expiry_asc",
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    query = db.query(FoodBatch)
    if search:
        pattern = f"%{search.strip()}%"
        query = query.filter(
            or_(
                FoodBatch.food_name.ilike(pattern),
                FoodBatch.batch_code.ilike(pattern),
                FoodBatch.supplier.ilike(pattern),
                FoodBatch.location.ilike(pattern),
            )
        )
    if category and category != "all":
        query = query.filter(FoodBatch.category == category)
    if status_filter and status_filter != "all":
        query = query.filter(FoodBatch.status == status_filter)

    sort_map = {
        "expiry_asc": (FoodBatch.expiry_date.asc(), FoodBatch.id.asc()),
        "expiry_desc": (FoodBatch.expiry_date.desc(), FoodBatch.id.desc()),
        "newest": (FoodBatch.created_at.desc(), FoodBatch.id.desc()),
        "risk_desc": (FoodBatch.expiry_date.asc(), FoodBatch.id.asc()),
    }
    query = query.order_by(*sort_map[sort])
    batches = query.all()
    items = [serialize_batch(b, user) for b in batches]
    if risk_level:
        items = [item for item in items if item["risk"]["level"] == risk_level]
    if sort == "risk_desc":
        items.sort(key=lambda item: (-item["risk"]["score"], item["risk"]["remaining_days"]))

    return {
        "items": items,
        "total": len(items),
        "inventory_total": db.query(FoodBatch).count(),
        "filters": {"search": search, "category": category, "status": status_filter, "risk_level": risk_level, "sort": sort},
        "categories": list(CATEGORY_RULES),
        "sort_options": list(SORT_OPTIONS),
    }


@router.post("", status_code=status.HTTP_201_CREATED, summary="Add a surplus food batch")
def create_batch(
    payload: BatchCreate,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("business", "retailer", "admin")),
):
    batch = FoodBatch(
        batch_code=f"SL-{uuid.uuid4().hex[:8].upper()}",
        food_name=payload.food_name,
        category=payload.category,
        quantity_kg=payload.quantity_kg,
        storage_type=payload.storage_type,
        storage_temp_c=payload.storage_temp_c,
        condition=payload.condition,
        received_date=payload.received_date,
        expiry_date=payload.expiry_date,
        location=payload.location,
        latitude=payload.latitude,
        longitude=payload.longitude,
        supplier=payload.supplier,
        status="Available",
        created_by=user.id,
    )
    db.add(batch)
    db.flush()
    risk = evaluate_risk(batch)
    audit(
        db,
        user,
        "BATCH_CREATED",
        "food_batch",
        batch.id,
        {
            "batch_code": batch.batch_code,
            "food_name": batch.food_name,
            "quantity_kg": batch.quantity_kg,
            "location": batch.location,
            "risk_score": risk["score"],
            "risk_level": risk["level"],
        },
    )
    if risk["level"] in {"High", "Critical"}:
        notify(
            db,
            f"{risk['level']} risk batch added: {batch.food_name}",
            f"{batch.batch_code} ({batch.quantity_kg:g} kg) scored {risk['score']:g} on the expiry risk engine. "
            f"{risk['immediate_action']}",
            severity="critical" if risk["level"] == "Critical" else "warning",
            type="high_risk_batch",
            batch_id=batch.id,
        )
    elif risk["remaining_days"] <= 3 and not risk["expired"]:
        notify(
            db,
            f"Expiry approaching: {batch.food_name}",
            f"{batch.batch_code} ({batch.quantity_kg:g} kg) has {risk['remaining_days']} day(s) of shelf life remaining. Review it for recovery.",
            severity="info",
            type="approaching_expiry",
            batch_id=batch.id,
        )
    db.commit()
    db.refresh(batch)
    return serialize_batch(batch, user)


@router.get("/{batch_id}", summary="Get one batch with live risk and latest recommendation")
def get_batch(
    batch_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    batch = _get_batch_or_404(db, batch_id)
    return serialize_batch(batch, user)


@router.put("/{batch_id}", summary="Edit a food batch")
def update_batch(
    batch_id: int,
    payload: BatchUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("business", "retailer", "admin")),
):
    batch = _get_batch_or_404(db, batch_id)
    _assert_can_manage(batch, user)
    if batch.status != "Available":
        raise HTTPException(status_code=409, detail="Recovered batches are kept as history and cannot be edited.")
    pending = _pending_approval(batch)
    if pending is not None:
        raise HTTPException(
            status_code=409,
            detail=f"Batch has a pending approval (#{pending.id}). Ask an administrator to decide it before editing.",
        )
    changes = payload.model_dump(exclude_unset=True)
    if not changes:
        raise HTTPException(status_code=400, detail="No fields were provided to update.")
    if "latitude" not in changes and "longitude" not in changes:
        pass
    elif ("latitude" in changes) != ("longitude" in changes):
        raise HTTPException(status_code=422, detail="Provide both latitude and longitude when changing the pickup point.")

    new_received = changes.get("received_date", batch.received_date)
    new_expiry = changes.get("expiry_date", batch.expiry_date)
    _validate_dates(new_received, new_expiry)
    new_lat = changes.get("latitude", batch.latitude)
    new_lng = changes.get("longitude", batch.longitude)
    if (new_lat is None) != (new_lng is None):
        raise HTTPException(status_code=422, detail="Provide both latitude and longitude, or neither.")

    for key, value in changes.items():
        setattr(batch, key, value)
    batch.updated_at = datetime.utcnow()
    risk = evaluate_risk(batch)
    audit(
        db,
        user,
        "BATCH_UPDATED",
        "food_batch",
        batch.id,
        {
            "batch_code": batch.batch_code,
            "food_name": batch.food_name,
            "changed_fields": sorted(changes.keys()),
            "risk_score": risk["score"],
            "risk_level": risk["level"],
        },
    )
    db.commit()
    db.refresh(batch)
    return serialize_batch(batch, user)


@router.delete("/{batch_id}", summary="Delete an available batch with no approval history")
def delete_batch(
    batch_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("business", "retailer", "admin")),
):
    batch = _get_batch_or_404(db, batch_id)
    _assert_can_manage(batch, user)
    if batch.status != "Available":
        raise HTTPException(status_code=409, detail="Recovered batches are kept as impact history and cannot be deleted.")
    if batch.approvals or batch.transactions:
        raise HTTPException(
            status_code=409,
            detail="This batch has approval or recovery history. It cannot be deleted; keep it for the audit trail.",
        )
    details = {
        "batch_code": batch.batch_code,
        "food_name": batch.food_name,
        "quantity_kg": batch.quantity_kg,
        "location": batch.location,
    }
    batch.recommendations.clear()
    db.flush()
    db.delete(batch)
    audit(db, user, "BATCH_DELETED", "food_batch", batch_id, details)
    db.commit()
    return {"message": f"Batch {details['batch_code']} ({details['food_name']}) was deleted.", "id": batch_id}
