"""Expiry Risk Intelligence Engine route."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import FoodBatch, User
from ..services.expiry_engine import evaluate_risk
from .deps import get_current_user

router = APIRouter(prefix="/risk", tags=["Expiry Risk Intelligence"])


@router.post("/evaluate/{batch_id}", summary="Run the explainable expiry-risk scoring engine")
def evaluate_batch_risk(
    batch_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    batch = db.get(FoodBatch, batch_id)
    if batch is None:
        raise HTTPException(status_code=404, detail="Food batch not found.")
    result = evaluate_risk(batch)
    return {
        **result,
        "batch_id": batch.id,
        "batch_code": batch.batch_code,
        "food_name": batch.food_name,
        "current_status": batch.status,
        "engine": "Rule-based expiry risk scoring v2.0",
        "evaluated_at": __import__("datetime").datetime.utcnow().isoformat() + "Z",
    }
