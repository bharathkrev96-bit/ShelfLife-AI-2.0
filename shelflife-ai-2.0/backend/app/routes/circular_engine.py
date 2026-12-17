"""Circular AI Decision Engine route."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import FoodBatch, RecoveryRecommendation, User
from ..services.circular_engine import evaluate_circular
from ..services.presenters import audit, circular_result_to_response
from .deps import get_current_user

router = APIRouter(prefix="/circular", tags=["Circular AI Decision Engine"])


@router.post("/recommend/{batch_id}", status_code=status.HTTP_201_CREATED, summary="Generate and persist a circular recovery recommendation")
def recommend_recovery(
    batch_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    batch = db.get(FoodBatch, batch_id)
    if batch is None:
        raise HTTPException(status_code=404, detail="Food batch not found.")
    if batch.status != "Available":
        raise HTTPException(
            status_code=409,
            detail="This batch is already recovered. Its recommendation is kept in the batch history; start a new batch for a fresh decision.",
        )
    result = evaluate_circular(batch)
    record = RecoveryRecommendation(
        batch_id=batch.id,
        recommended_pathway=result["recommended_pathway"],
        risk_score=result["risk_score"],
        risk_level=result["risk_level"],
        reason=result["reason"],
        alternatives=result["alternatives"],
        eligibility_status=result["eligibility_status"],
        factors=result["factors"],
        human_approval_required=True,
        created_by=user.id,
    )
    db.add(record)
    db.flush()
    audit(
        db,
        user,
        "RECOMMENDATION_GENERATED",
        "recovery_recommendation",
        record.id,
        {
            "batch_id": batch.id,
            "batch_code": batch.batch_code,
            "food_name": batch.food_name,
            "pathway": record.recommended_pathway,
            "risk_score": record.risk_score,
            "risk_level": record.risk_level,
            "eligibility_status": record.eligibility_status,
        },
    )
    db.commit()
    db.refresh(record)
    response = circular_result_to_response(result, record.id, record.created_at)
    response.update(
        {
            "batch_id": batch.id,
            "batch_code": batch.batch_code,
            "food_name": batch.food_name,
            "engine": "Circular AI rule-based decision engine v2.0",
        }
    )
    return response
