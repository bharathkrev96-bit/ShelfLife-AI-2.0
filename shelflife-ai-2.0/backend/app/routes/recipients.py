"""Recipient directory and safety-aware recipient matching routes."""
from __future__ import annotations

from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import FoodBatch, Recipient, User
from ..schemas import MatchingRequest
from ..services.circular_engine import evaluate_circular
from ..services.matching_engine import explain_no_matches, match_recipients
from ..services.presenters import serialize_batch, serialize_recipient
from ..services.rules import PATHWAY_META
from .deps import get_current_user

router = APIRouter(tags=["Recipients & Matching"])


@router.get("/recipients", summary="List recovery recipients and facilities")
def list_recipients(
    org_type: str | None = Query(default=None),
    pathway: str | None = Query(default=None),
    category: str | None = Query(default=None),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    recipients = db.query(Recipient).order_by(Recipient.name.asc()).all()
    types = sorted({r.org_type for r in recipients})
    filtered = []
    for recipient in recipients:
        if org_type and org_type != "all" and recipient.org_type != org_type:
            continue
        if pathway and pathway != "all" and pathway not in (recipient.accepted_pathways or []):
            continue
        if category and category != "all" and category not in (recipient.accepted_categories or []):
            continue
        filtered.append(serialize_recipient(recipient))
    return {
        "items": filtered,
        "total": len(filtered),
        "directory_total": len(recipients),
        "org_types": types,
        "pathways": [
            {"pathway": key, "label": meta["label"]} for key, meta in PATHWAY_META.items() if key != "HUMAN_REVIEW"
        ],
        "map_attribution": "OpenStreetMap contributors",
    }


@router.post("/matching/recommend/{batch_id}", summary="Rank eligible recipients for the recommended or an allowed pathway")
def recommend_recipients(
    batch_id: int,
    payload: MatchingRequest | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    payload = payload or MatchingRequest()
    batch = db.get(FoodBatch, batch_id)
    if batch is None:
        raise HTTPException(status_code=404, detail="Food batch not found.")
    if batch.status != "Available":
        raise HTTPException(status_code=409, detail="This batch is already recovered. Recipient matching is only available for active surplus.")

    circular = evaluate_circular(batch)
    recommended = circular["recommended_pathway"]
    alternative_pathways = [alt["pathway"] for alt in circular["alternatives"]]
    allowed_for_matching = ({recommended} if recommended != "HUMAN_REVIEW" else set()) | set(alternative_pathways)
    requested = payload.pathway
    resolved = requested or recommended
    blocked = False
    message = ""
    matches: list = []

    if resolved == "HUMAN_REVIEW":
        message = explain_no_matches(batch, resolved, [])
    elif resolved == "DONATION" and not circular["donation_eligible"]:
        blocked = True
        reasons = circular["blocked_reasons"] + circular["review_reasons"]
        message = "Donation matching is blocked: " + " ".join(reasons or ["this batch is not eligible for donation."])
    elif resolved not in allowed_for_matching:
        blocked = True
        allowed_labels = ", ".join(PATHWAY_META[p]["label"] for p in sorted(allowed_for_matching) if p != resolved)
        message = (
            f"The Circular AI engine does not permit {PATHWAY_META[resolved]['label']} matching for this batch. "
            f"Allowed pathway matches: {allowed_labels or 'none'}. Food safety eligibility cannot be overridden by matching."
        )
    else:
        recipients = db.query(Recipient).all()
        matches = match_recipients(batch, resolved, recipients, limit=payload.limit)
        if matches:
            message = (
                f"{len(matches)} eligible recipient{'s' if len(matches) != 1 else ''} ranked for "
                f"{PATHWAY_META[resolved]['label']}."
            )
        else:
            message = explain_no_matches(batch, resolved, recipients)

    response_matches = []
    for match in matches:
        item = {**serialize_recipient(match["recipient"]), **{k: v for k, v in match.items() if k != "recipient"}}
        response_matches.append(item)

    return {
        "batch_id": batch.id,
        "batch": serialize_batch(batch, user),
        "requested_pathway": requested,
        "evaluated_pathway": resolved,
        "pathway_label": PATHWAY_META[resolved]["label"],
        "recommended_pathway": recommended,
        "recommended_label": PATHWAY_META[recommended]["label"],
        "alternative_pathways": [
            {"pathway": p, "label": PATHWAY_META[p]["label"]}
            for p in alternative_pathways
            if p in allowed_for_matching
        ],
        "blocked": blocked,
        "message": message,
        "donation_eligible": circular["donation_eligible"],
        "eligibility_status": circular["eligibility_status"],
        "matches": response_matches,
        "count": len(response_matches),
        "generated_at": datetime.utcnow().isoformat() + "Z",
        "safety_note": "Recipient matching only ranks eligible recipients for a pathway already permitted by the Circular AI engine. It never overrides expiry, condition or storage blocks.",
    }
