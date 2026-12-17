"""JSON serializers that keep API responses consistent across routes."""
from __future__ import annotations

from datetime import date
from typing import Any

from ..models import ApprovalRequest, FoodBatch, Recipient, RecoveryRecommendation, User
from .expiry_engine import evaluate_risk
from .rules import PATHWAY_META, RISK_DISCLAIMER, ROLE_LABELS, allowed_recovery_pathways


def serialize_user(user: User) -> dict[str, Any]:
    return {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "organization_name": user.organization_name,
        "role": user.role,
        "role_label": ROLE_LABELS.get(user.role, user.role),
        "is_active": user.is_active,
        "created_at": user.created_at,
    }


def _public_user(user: User | None) -> dict[str, Any] | None:
    if user is None:
        return None
    return {
        "id": user.id,
        "full_name": user.full_name,
        "organization_name": user.organization_name,
        "role": user.role,
        "role_label": ROLE_LABELS.get(user.role, user.role),
    }


def serialize_recipient(recipient: Recipient) -> dict[str, Any]:
    return {
        "id": recipient.id,
        "name": recipient.name,
        "org_type": recipient.org_type,
        "contact_email": recipient.contact_email,
        "phone": recipient.phone,
        "address": recipient.address,
        "latitude": recipient.latitude,
        "longitude": recipient.longitude,
        "accepted_categories": recipient.accepted_categories or [],
        "accepted_pathways": recipient.accepted_pathways or [],
        "accepted_pathway_labels": [PATHWAY_META.get(p, {}).get("label", p) for p in (recipient.accepted_pathways or [])],
        "required_quantity_kg": recipient.required_quantity_kg,
        "max_capacity_kg": recipient.max_capacity_kg,
        "current_load_kg": recipient.current_load_kg,
        "available_capacity_kg": round(max(0.0, recipient.max_capacity_kg - recipient.current_load_kg), 2),
        "has_cold_storage": recipient.has_cold_storage,
        "operating_status": recipient.operating_status,
        "operating_hours": recipient.operating_hours,
        "created_at": recipient.created_at,
    }


def eligibility_text(status: str) -> str:
    return {
        "Eligible": "Eligible for donation",
        "Conditional": "Conditional - human review needed",
        "Blocked": "Donation blocked",
    }.get(status, status)


def serialize_recommendation(rec: RecoveryRecommendation) -> dict[str, Any]:
    return {
        "id": rec.id,
        "batch_id": rec.batch_id,
        "recommended_pathway": rec.recommended_pathway,
        "pathway_label": PATHWAY_META.get(rec.recommended_pathway, {}).get("label", rec.recommended_pathway),
        "risk_score": rec.risk_score,
        "risk_level": rec.risk_level,
        "reason": rec.reason,
        "alternatives": rec.alternatives or [],
        "eligibility_status": rec.eligibility_status,
        "eligibility_label": eligibility_text(rec.eligibility_status),
        "donation_eligible": rec.eligibility_status == "Eligible",
        "factors": rec.factors or [],
        "human_approval_required": rec.human_approval_required,
        "created_at": rec.created_at,
        "created_by": rec.created_by,
        "disclaimer": RISK_DISCLAIMER,
        "stored": True,
    }


def circular_result_to_response(result: dict[str, Any], recommendation_id: int | None = None, created_at=None) -> dict[str, Any]:
    """Serialize a live engine result, optionally with the persisted record id."""
    data = dict(result)
    data["id"] = recommendation_id
    data["created_at"] = created_at
    data["stored"] = recommendation_id is not None
    return data


def serialize_batch(batch: FoodBatch, user: User | None = None, today: date | None = None) -> dict[str, Any]:
    risk = evaluate_risk(batch, today=today)
    recs = sorted(batch.recommendations, key=lambda r: (r.created_at, r.id or 0))
    latest_rec = recs[-1] if recs else None
    approvals = sorted(batch.approvals, key=lambda a: (a.created_at, a.id or 0))
    latest_approval = approvals[-1] if approvals else None

    can_manage = False
    if user is not None:
        can_manage = user.role == "admin" or (
            user.role in {"business", "retailer"} and batch.created_by == user.id
        )

    return {
        "id": batch.id,
        "batch_code": batch.batch_code,
        "food_name": batch.food_name,
        "category": batch.category,
        "quantity_kg": batch.quantity_kg,
        "storage_type": batch.storage_type,
        "storage_temp_c": batch.storage_temp_c,
        "condition": batch.condition,
        "received_date": batch.received_date,
        "expiry_date": batch.expiry_date,
        "location": batch.location,
        "latitude": batch.latitude,
        "longitude": batch.longitude,
        "supplier": batch.supplier,
        "status": batch.status,
        "created_by": batch.created_by,
        "creator": _public_user(batch.creator),
        "created_at": batch.created_at,
        "updated_at": batch.updated_at,
        "risk": risk,
        "available_recovery_options": allowed_recovery_pathways(batch.category),
        "latest_recommendation": serialize_recommendation(latest_rec) if latest_rec else None,
        "latest_approval": {
            "id": latest_approval.id,
            "status": latest_approval.status,
            "pathway": latest_approval.pathway,
            "pathway_label": PATHWAY_META.get(latest_approval.pathway, {}).get("label", latest_approval.pathway),
            "created_at": latest_approval.created_at,
        }
        if latest_approval
        else None,
        "can_manage": can_manage,
    }


def serialize_approval(approval: ApprovalRequest, today: date | None = None) -> dict[str, Any]:
    batch = approval.batch
    today = today or date.today()
    risk = evaluate_risk(batch, today=today)
    is_pending = approval.status in {"Pending", "Inspection Requested"}
    return {
        "id": approval.id,
        "batch_id": approval.batch_id,
        "recommendation_id": approval.recommendation_id,
        "recipient_id": approval.recipient_id,
        "pathway": approval.pathway,
        "pathway_label": PATHWAY_META.get(approval.pathway, {}).get("label", approval.pathway),
        "status": approval.status,
        "notes": approval.notes,
        "decision_notes": approval.decision_notes,
        "created_at": approval.created_at,
        "reviewed_at": approval.reviewed_at,
        "reviewed_by": approval.reviewed_by,
        "is_pending": is_pending,
        "batch": {
            "id": batch.id,
            "batch_code": batch.batch_code,
            "food_name": batch.food_name,
            "category": batch.category,
            "quantity_kg": batch.quantity_kg,
            "storage_type": batch.storage_type,
            "storage_temp_c": batch.storage_temp_c,
            "condition": batch.condition,
            "received_date": batch.received_date,
            "expiry_date": batch.expiry_date,
            "location": batch.location,
            "latitude": batch.latitude,
            "longitude": batch.longitude,
            "supplier": batch.supplier,
            "status": batch.status,
            "expiry_date_current": batch.expiry_date,
        },
        "risk": risk,
        "recipient": serialize_recipient(approval.recipient) if approval.recipient else None,
        "requester": _public_user(approval.requester),
        "reviewer": _public_user(approval.reviewer),
        "recommendation": serialize_recommendation(approval.recommendation) if approval.recommendation else None,
    }


def audit(db, user: User | None, action: str, entity_type: str, entity_id: int | None, details: dict[str, Any] | None = None):
    from ..models import AuditLog

    log = AuditLog(
        user_id=user.id if user else None,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        details=details or {},
    )
    db.add(log)
    return log


def notify(
    db,
    title: str,
    message: str,
    severity: str = "info",
    type: str = "system",
    batch_id: int | None = None,
    user_id: int | None = None,
    audience_role: str | None = None,
    created_at=None,
    is_read: bool = False,
):
    from ..models import Notification, utcnow

    item = Notification(
        title=title,
        message=message,
        severity=severity,
        type=type,
        batch_id=batch_id,
        user_id=user_id,
        audience_role=audience_role,
        created_at=created_at or utcnow(),
        is_read=is_read,
    )
    db.add(item)
    return item
