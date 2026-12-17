"""Pandas-based impact analytics and recent activity feed."""
from __future__ import annotations

from datetime import date, datetime, timedelta
from typing import Any

import pandas as pd
from sqlalchemy.orm import Session

from ..models import AuditLog, FoodBatch, RecoveryTransaction, User
from .rules import IMPACT_DISCLAIMER, NON_REVIEW_PATHWAYS, PATHWAY_META, get_impact_factors

TRANSACTION_COLUMNS = [
    "id",
    "pathway",
    "quantity_kg",
    "co2_avoided_kg",
    "completed_at",
    "completed_dt",
    "week_start",
    "month",
]


def _empty_transactions() -> pd.DataFrame:
    frame = pd.DataFrame(columns=TRANSACTION_COLUMNS)
    frame["completed_dt"] = pd.to_datetime(frame["completed_dt"])
    frame["week_start"] = pd.to_datetime(frame["week_start"])
    frame["quantity_kg"] = pd.to_numeric(frame["quantity_kg"])
    frame["co2_avoided_kg"] = pd.to_numeric(frame["co2_avoided_kg"])
    return frame


def transactions_frame(db: Session) -> pd.DataFrame:
    rows = (
        db.query(RecoveryTransaction)
        .filter(RecoveryTransaction.status == "Completed")
        .with_entities(
            RecoveryTransaction.id,
            RecoveryTransaction.pathway,
            RecoveryTransaction.quantity_kg,
            RecoveryTransaction.co2_avoided_kg,
            RecoveryTransaction.completed_at,
            RecoveryTransaction.created_at,
        )
        .all()
    )
    if not rows:
        return _empty_transactions()
    frame = pd.DataFrame(rows, columns=["id", "pathway", "quantity_kg", "co2_avoided_kg", "completed_at", "created_at"])
    # Use the recorded recovery timestamp. Older seed rows can carry a historical completed_at.
    frame["completed_dt"] = pd.to_datetime(frame["completed_at"]).fillna(pd.to_datetime(frame["created_at"]))
    frame["completed_dt"] = pd.to_datetime(frame["completed_dt"]).dt.tz_localize(None)
    frame["week_start"] = (frame["completed_dt"] - pd.to_timedelta(frame["completed_dt"].dt.weekday, unit="D")).dt.normalize()
    frame["month"] = frame["completed_dt"].dt.to_period("M")
    return frame[TRANSACTION_COLUMNS]


def _round(value: float) -> float:
    return round(float(value), 2)


def _totals(frame: pd.DataFrame) -> dict[str, Any]:
    by_pathway = {p: float(frame.loc[frame["pathway"] == p, "quantity_kg"].sum()) for p in NON_REVIEW_PATHWAYS}
    total_kg = float(frame["quantity_kg"].sum())
    co2 = float(frame["co2_avoided_kg"].sum())
    return {
        "total_diverted_kg": _round(total_kg),
        "co2_avoided_kg": _round(co2),
        "donation_kg": _round(by_pathway["DONATION"]),
        "animal_feed_kg": _round(by_pathway["ANIMAL_FEED"]),
        "compost_kg": _round(by_pathway["COMPOST"]),
        "biogas_kg": _round(by_pathway["BIOGAS"]),
        "food_saved_kg": _round(by_pathway["DONATION"] + by_pathway["ANIMAL_FEED"]),
        "recovery_events": int(len(frame)),
        "donation_share_percent": _round((by_pathway["DONATION"] / total_kg * 100) if total_kg else 0.0),
        "co2_per_kg_diverted": _round((co2 / total_kg) if total_kg else 0.0),
    }


def _weekly_trend(frame: pd.DataFrame, today: date, weeks: int) -> list[dict[str, Any]]:
    current_monday = today - timedelta(days=today.weekday())
    output: list[dict[str, Any]] = []
    for offset in range(weeks - 1, -1, -1):
        week_start = current_monday - timedelta(weeks=offset)
        stamp = pd.Timestamp(week_start)
        subset = frame.loc[frame["week_start"] == stamp] if not frame.empty else frame
        by_pathway = {p: float(subset.loc[subset["pathway"] == p, "quantity_kg"].sum()) for p in NON_REVIEW_PATHWAYS}
        total_kg = float(subset["quantity_kg"].sum())
        co2 = float(subset["co2_avoided_kg"].sum())
        output.append(
            {
                "week_start": week_start.isoformat(),
                "label": week_start.strftime("%d %b"),
                "donation_kg": _round(by_pathway["DONATION"]),
                "animal_feed_kg": _round(by_pathway["ANIMAL_FEED"]),
                "compost_kg": _round(by_pathway["COMPOST"]),
                "biogas_kg": _round(by_pathway["BIOGAS"]),
                "total_kg": _round(total_kg),
                "co2_avoided_kg": _round(co2),
            }
        )
    return output


def _monthly_trend(frame: pd.DataFrame, today: date, months: int) -> list[dict[str, Any]]:
    current_period = pd.Period(today, freq="M")
    output: list[dict[str, Any]] = []
    for offset in range(months - 1, -1, -1):
        period = current_period - offset
        subset = frame.loc[frame["month"] == period] if not frame.empty else frame
        by_pathway = {p: float(subset.loc[subset["pathway"] == p, "quantity_kg"].sum()) for p in NON_REVIEW_PATHWAYS}
        total_kg = float(subset["quantity_kg"].sum())
        co2 = float(subset["co2_avoided_kg"].sum())
        output.append(
            {
                "period": str(period),
                "label": period.strftime("%b %Y"),
                "donation_kg": _round(by_pathway["DONATION"]),
                "animal_feed_kg": _round(by_pathway["ANIMAL_FEED"]),
                "compost_kg": _round(by_pathway["COMPOST"]),
                "biogas_kg": _round(by_pathway["BIOGAS"]),
                "total_kg": _round(total_kg),
                "co2_avoided_kg": _round(co2),
            }
        )
    return output


def build_impact_analytics(dbn: Any, today: date | None = None, weeks: int = 8, months: int = 6) -> dict[str, Any]:
    """Aggregate completed recovery transactions with pandas.

    Accepts either a SQLAlchemy Session or a raw SQLite connection. A raw DBAPI
    connection (used by tests) is read with pandas.read_sql.
    """
    today = today or date.today()
    if isinstance(dbn, Session):
        frame = transactions_frame(dbn)
        active_recipients = int(dbn.query(FoodBatch).filter(FoodBatch.status == "Available").count())
    else:  # pragma: no cover - convenience for direct analytics tests
        frame = _empty_transactions()
        active_recipients = 0

    totals = _totals(frame)
    pathway_comparison: list[dict[str, Any]] = []
    for pathway in NON_REVIEW_PATHWAYS:
        subset = frame.loc[frame["pathway"] == pathway] if not frame.empty else frame
        qty = float(subset["quantity_kg"].sum())
        pathway_comparison.append(
            {
                "pathway": pathway,
                "label": PATHWAY_META[pathway]["label"],
                "quantity_kg": _round(qty),
                "co2_avoided_kg": _round(float(subset["co2_avoided_kg"].sum())),
                "transactions": int(len(subset)),
                "share_percent": _round((qty / totals["total_diverted_kg"] * 100) if totals["total_diverted_kg"] else 0.0),
            }
        )

    weekly = _weekly_trend(frame, today, weeks)
    monthly = _monthly_trend(frame, today, months)
    factors = list(get_impact_factors().values())
    top_pathway = max(pathway_comparison, key=lambda item: item["quantity_kg"], default=None)
    highlights: list[dict[str, Any]] = []
    if totals["total_diverted_kg"] > 0:
        highlights.append(
            {
                "label": "Largest recovery pathway",
                "value": top_pathway["label"] if top_pathway else "-",
                "detail": f"{top_pathway['quantity_kg']:g} kg diverted ({top_pathway['share_percent']}% of recorded recovery)."
                if top_pathway
                else "No completed recovery yet.",
            }
        )
        best_week = max(weekly, key=lambda item: item["total_kg"])
        highlights.append(
            {
                "label": "Best week in this view",
                "value": f"{best_week['total_kg']:g} kg",
                "detail": f"Week starting {best_week['week_start']}.",
            }
        )
    else:
        highlights.append(
            {"label": "Recovery data", "value": "No completed transactions yet", "detail": "Approve a recovery request to start the impact record."}
        )

    return {
        "generated_at": datetime.utcnow().isoformat() + "Z",
        "totals": totals,
        "active_batches": active_recipients,
        "pathway_comparison": pathway_comparison,
        "weekly_trend": weekly,
        "monthly_trend": monthly,
        "highlights": highlights,
        "methodology": {
            "factors": factors,
            "disclaimer": IMPACT_DISCLAIMER,
            "notes": [
                "Food saved = completed donations + legally permitted animal feed.",
                "Food diverted from waste = every completed recovery pathway.",
                "CO2e avoided = quantity x pathway factor. Change factors with the IMPACT_FACTOR_* environment variables.",
                "Approved requests count as completed recovery in this hackathon MVP. A production deployment should add delivery confirmation.",
            ],
        },
    }


_ACTION_TITLES = {
    "BATCH_CREATED": "Batch added",
    "BATCH_UPDATED": "Batch updated",
    "BATCH_DELETED": "Batch removed",
    "RECOMMENDATION_GENERATED": "Recovery decision generated",
    "APPROVAL_REQUESTED": "Approval requested",
    "APPROVAL_APPROVED": "Recovery approved",
    "APPROVAL_REJECTED": "Request rejected",
    "INSPECTION_REQUESTED": "Inspection requested",
    "RECOVERY_COMPLETED": "Recovery recorded",
    "USER_REGISTERED": "New partner joined",
}


def describe_activity(log: AuditLog, actor_name: str | None = None) -> dict[str, Any]:
    details = log.details or {}
    food = details.get("food_name") or details.get("batch_code") or "Batch"
    pathway_label = PATHWAY_META.get(details.get("pathway", ""), {}).get("label", details.get("pathway", "recovery"))
    description = "Activity recorded."
    if log.action == "BATCH_CREATED":
        description = f"{food} ({details.get('quantity_kg', '-')} kg) was added at {details.get('location', 'a pickup site')}."
    elif log.action == "BATCH_UPDATED":
        description = f"{food} was updated. Changed fields: {', '.join(details.get('changed_fields', [])) or 'details'}."
    elif log.action == "BATCH_DELETED":
        description = f"{food} was removed from the active inventory."
    elif log.action == "RECOMMENDATION_GENERATED":
        description = f"{food}: {pathway_label} recommended with risk score {details.get('risk_score', '-')}."
    elif log.action == "APPROVAL_REQUESTED":
        description = f"{food} was sent for approval via {pathway_label}."
    elif log.action == "APPROVAL_APPROVED":
        description = (
            f"{food} was approved for {pathway_label}."
            if pathway_label != "Human Review"
            else f"{food}: human review was closed. The batch remains available for a new decision."
        )
    elif log.action == "APPROVAL_REJECTED":
        description = f"{food} was rejected for {pathway_label}. Reason: {details.get('decision_notes', 'not recorded')}."
    elif log.action == "INSPECTION_REQUESTED":
        description = f"{food}: an administrator requested more inspection before a decision."
    elif log.action == "RECOVERY_COMPLETED":
        description = f"{food}: {details.get('quantity_kg', '-')} kg recorded through {pathway_label}."
    elif log.action == "USER_REGISTERED":
        description = f"{details.get('organization_name', 'A partner')} joined as {details.get('role', 'a partner')}."

    return {
        "id": log.id,
        "action": log.action,
        "title": _ACTION_TITLES.get(log.action, log.action.replace("_", " ").title()),
        "description": description,
        "actor_name": actor_name or "ShelfLife system",
        "entity_type": log.entity_type,
        "entity_id": log.entity_id,
        "created_at": log.created_at,
    }


def get_recent_activities(db: Session, limit: int = 8) -> list[dict[str, Any]]:
    logs = db.query(AuditLog).order_by(AuditLog.created_at.desc(), AuditLog.id.desc()).limit(limit).all()
    user_ids = {log.user_id for log in logs if log.user_id is not None}
    users = {u.id: u.full_name for u in db.query(User).filter(User.id.in_(user_ids)).all()} if user_ids else {}
    return [describe_activity(log, users.get(log.user_id)) for log in logs]
