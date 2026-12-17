"""Notification centre routes. Notifications are targeted to a user, a role or everyone."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import and_, or_, update
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Notification, User
from ..services.presenters import notify
from .deps import get_current_user

router = APIRouter(prefix="/notifications", tags=["Notification Centre"])


def _visibility(user: User):
    return or_(
        Notification.user_id == user.id,
        and_(
            Notification.user_id.is_(None),
            or_(Notification.audience_role.is_(None), Notification.audience_role == user.role),
        ),
    )


def _serialize(item: Notification) -> dict:
    return {
        "id": item.id,
        "title": item.title,
        "message": item.message,
        "severity": item.severity,
        "type": item.type,
        "batch_id": item.batch_id,
        "batch_code": item.batch.batch_code if item.batch else None,
        "audience_role": item.audience_role,
        "is_read": item.is_read,
        "created_at": item.created_at,
        "link": f"/app/inventory/{item.batch_id}" if item.batch_id else None,
    }


@router.get("", summary="List notifications visible to the signed-in user")
def list_notifications(
    unread_only: bool = Query(default=False),
    severity: str | None = Query(default=None),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    query = db.query(Notification).filter(_visibility(user))
    if unread_only:
        query = query.filter(Notification.is_read.is_(False))
    if severity and severity != "all":
        query = query.filter(Notification.severity == severity)
    rows = query.order_by(Notification.created_at.desc(), Notification.id.desc()).limit(100).all()
    unread_count = (
        db.query(Notification)
        .filter(_visibility(user), Notification.is_read.is_(False))
        .count()
    )
    severity_counts = {"critical": 0, "warning": 0, "success": 0, "info": 0}
    for item in db.query(Notification).filter(_visibility(user)).all():
        severity_counts[item.severity] = severity_counts.get(item.severity, 0) + 1
    return {
        "items": [_serialize(item) for item in rows],
        "total": len(rows),
        "unread_count": unread_count,
        "severity_counts": severity_counts,
    }


@router.post("/{notification_id}/read", summary="Mark one notification as read")
def mark_read(
    notification_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    item = db.query(Notification).filter(Notification.id == notification_id, _visibility(user)).first()
    if item is None:
        raise HTTPException(status_code=404, detail="Notification not found.")
    item.is_read = True
    db.commit()
    db.refresh(item)
    return _serialize(item)


@router.post("/read-all", summary="Mark all visible notifications as read")
def mark_all_read(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    result = db.execute(
        update(Notification)
        .where(_visibility(user), Notification.is_read.is_(False))
        .values(is_read=True)
    )
    db.commit()
    return {"message": "All notifications marked as read.", "updated": result.rowcount or 0}


@router.post("/demo-alert", summary="Create a test notification for the signed-in user")
def demo_alert(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    item = notify(
        db,
        "Demo alert",
        "This is a test notification from the ShelfLife AI 2.0 notification centre.",
        severity="info",
        type="demo",
        user_id=user.id,
    )
    db.commit()
    db.refresh(item)
    return _serialize(item)
