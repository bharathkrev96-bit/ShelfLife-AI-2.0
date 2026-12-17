"""Public health and landing-page statistics routes."""
from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import FoodBatch, Recipient
from ..services.impact_engine import build_impact_analytics

router = APIRouter(tags=["Public"])


@router.get("/health", summary="Service health check")
def health(db: Session = Depends(get_db)):
    db.execute(text("SELECT 1"))
    return {"status": "ok", "service": "ShelfLife AI 2.0 API"}


@router.get("/public/stats", summary="Live platform statistics for the landing page")
def public_stats(db: Session = Depends(get_db)):
    impact = build_impact_analytics(db)
    totals = impact["totals"]
    batch_count = db.query(FoodBatch).count()
    active_batches = db.query(FoodBatch).filter(FoodBatch.status == "Available").count()
    active_recipients = (
        db.query(Recipient).filter(Recipient.operating_status.in_(["Active", "Limited"])).count()
    )
    active_kg = sum(
        b.quantity_kg for b in db.query(FoodBatch).filter(FoodBatch.status == "Available").all()
    )
    recovered_kg = totals["total_diverted_kg"]
    recovery_rate = round(recovered_kg / (recovered_kg + active_kg) * 100, 1) if (recovered_kg + active_kg) else 0.0
    return {
        "batches_logged": batch_count,
        "active_batches": active_batches,
        "active_recipients": active_recipients,
        "food_saved_kg": totals["food_saved_kg"],
        "food_diverted_kg": recovered_kg,
        "co2_avoided_kg": totals["co2_avoided_kg"],
        "recovery_rate_percent": recovery_rate,
        "impact": totals,
        "disclaimer": impact["methodology"]["disclaimer"],
    }
