"""Dashboard summary built from live database records and engines."""
from __future__ import annotations

from datetime import datetime
from typing import Any

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import ApprovalRequest, FoodBatch, Notification, Recipient, User
from ..services.circular_engine import evaluate_circular
from ..services.expiry_engine import evaluate_risk
from ..services.impact_engine import build_impact_analytics, get_recent_activities
from ..services.presenters import notify
from ..services.rules import PATHWAY_META, RISK_DISCLAIMER
from .deps import get_current_user

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("/summary", summary="Live dashboard metrics, charts and alerts")
def dashboard_summary(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    now = datetime.utcnow()
    impact = build_impact_analytics(db, today=now.date())
    totals = impact["totals"]

    batches = db.query(FoodBatch).all()
    active_batches = [b for b in batches if b.status == "Available"]
    total_surplus_kg = sum(b.quantity_kg for b in active_batches)

    risk_counts: dict[str, int] = {"Low": 0, "Medium": 0, "High": 0, "Critical": 0}
    urgent: list[dict[str, Any]] = []
    for batch in active_batches:
        risk = evaluate_risk(batch, today=now.date())
        risk_counts[risk["level"]] = risk_counts.get(risk["level"], 0) + 1
        if risk["level"] in {"High", "Critical"}:
            circular = evaluate_circular(batch, today=now.date())
            urgent.append(
                {
                    "id": batch.id,
                    "batch_code": batch.batch_code,
                    "food_name": batch.food_name,
                    "category": batch.category,
                    "quantity_kg": batch.quantity_kg,
                    "expiry_date": batch.expiry_date,
                    "remaining_days": risk["remaining_days"],
                    "expired": risk["expired"],
                    "risk_score": risk["score"],
                    "risk_level": risk["level"],
                    "recommended_pathway": circular["recommended_pathway"],
                    "pathway_label": circular["pathway_label"],
                    "target": f"/app/inventory/{batch.id}",
                }
            )
    urgent.sort(key=lambda item: (-item["risk_score"], item["remaining_days"]))

    pending_requests = (
        db.query(ApprovalRequest)
        .filter(ApprovalRequest.status.in_(["Pending", "Inspection Requested"]))
        .all()
    )
    pending_donations = sum(1 for r in pending_requests if r.pathway == "DONATION" and r.status == "Pending")

    recovered_kg = totals["total_diverted_kg"]
    recovery_success_rate = (
        round(recovered_kg / (recovered_kg + total_surplus_kg) * 100, 1)
        if (recovered_kg + total_surplus_kg) > 0
        else 0.0
    )

    try:
        db.execute(text("SELECT 1"))
        db_status = ("Operational", "SQLite database reachable")
    except Exception:  # pragma: no cover - defensive status only
        db_status = ("Degraded", "Database check failed")

    active_recipients = (
        db.query(Recipient).filter(Recipient.operating_status == "Active").count()
    )
    unread_notifications = (
        db.query(Notification)
        .filter(
            Notification.is_read.is_(False),
            (Notification.user_id == user.id)
            | ((Notification.user_id.is_(None)) & ((Notification.audience_role.is_(None)) | (Notification.audience_role == user.role))),
        )
        .count()
    )

    trend = [
        {
            "week_start": row["week_start"],
            "label": row["label"],
            "recovered_kg": row["total_kg"],
            "food_saved_kg": round(row["donation_kg"] + row["animal_feed_kg"], 2),
            "co2_avoided_kg": row["co2_avoided_kg"],
        }
        for row in impact["weekly_trend"]
    ]

    pathway_distribution = [
        {
            "pathway": row["pathway"],
            "label": row["label"],
            "quantity_kg": row["quantity_kg"],
            "co2_avoided_kg": row["co2_avoided_kg"],
            "share_percent": row["share_percent"],
        }
        for row in impact["pathway_comparison"]
    ]

    recent_activities = get_recent_activities(db, limit=8)

    system_status = {
        "overall": "Operational" if db_status[0] == "Operational" else "Degraded",
        "checked_at": now.isoformat() + "Z",
        "services": [
            {"name": "API gateway", "status": "Online", "detail": "FastAPI routes responding"},
            {"name": "Data store", "status": db_status[0], "detail": db_status[1]},
            {"name": "Expiry risk engine", "status": "Active", "detail": "Rule-based scoring, version 2.0"},
            {"name": "Circular decision engine", "status": "Active", "detail": "Donation safety gates enabled"},
            {"name": "Human approval gate", "status": "Enforced", "detail": "No automatic donation approval"},
        ],
    }

    return {
        "generated_at": now.isoformat() + "Z",
        "metrics": {
            "total_batches": len(batches),
            "active_batches": len(active_batches),
            "total_surplus_kg": round(total_surplus_kg, 2),
            "food_saved_kg": totals["food_saved_kg"],
            "food_waste_prevented_kg": totals["total_diverted_kg"],
            "co2_avoided_kg": totals["co2_avoided_kg"],
            "pending_donations": pending_donations,
            "pending_approvals": len(pending_requests),
            "high_risk_batches": risk_counts["High"] + risk_counts["Critical"],
            "critical_batches": risk_counts["Critical"],
            "recovery_success_rate": recovery_success_rate,
            "active_recipients": active_recipients,
            "unread_notifications": unread_notifications,
        },
        "trend": trend,
        "risk_distribution": [
            {"level": level, "label": f"{level} risk", "count": risk_counts[level]} for level in ("Low", "Medium", "High", "Critical")
        ],
        "pathway_distribution": pathway_distribution,
        "urgent_batches": urgent[:6],
        "recent_activities": recent_activities,
        "system_status": system_status,
        "definitions": {
            "total_surplus_kg": "Total kilograms in batches with status Available.",
            "food_saved_kg": "Completed donations plus legally permitted animal feed.",
            "food_waste_prevented_kg": "All completed recovery transactions.",
            "recovery_success_rate": "Completed recovery kilograms divided by completed recovery plus current available surplus.",
            "pending_donations": "Donation approval requests waiting for an administrator decision.",
        },
        "disclaimers": {
            "risk": RISK_DISCLAIMER,
            "impact": impact["methodology"]["disclaimer"],
        },
    }
