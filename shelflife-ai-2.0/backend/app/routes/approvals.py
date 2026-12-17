"""Human approval workflow and audit trail.

No donation is ever approved automatically. Only an administrator can decide a
request, and an approval re-checks the current safety gates at decision time.
"""
from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import ApprovalRequest, FoodBatch, Recipient, RecoveryRecommendation, RecoveryTransaction, User
from ..schemas import ApprovalCreate, ApprovalDecision, RejectionDecision
from ..services.circular_engine import evaluate_circular
from ..services.matching_engine import score_recipient
from ..services.presenters import audit, notify, serialize_approval
from ..services.rules import PATHWAY_META, impact_for_kg
from .deps import get_current_user, require_roles

router = APIRouter(prefix="/approvals", tags=["Human Approval Workflow"])

PENDING_STATES = {"Pending", "Inspection Requested"}


def _get_approval(db: Session, approval_id: int) -> ApprovalRequest:
    approval = db.get(ApprovalRequest, approval_id)
    if approval is None:
        raise HTTPException(status_code=404, detail="Approval request not found.")
    return approval


def _live_pending(db: Session, batch_id: int) -> ApprovalRequest | None:
    return (
        db.query(ApprovalRequest)
        .filter(ApprovalRequest.batch_id == batch_id, ApprovalRequest.status.in_(list(PENDING_STATES)))
        .order_by(ApprovalRequest.created_at.desc())
        .first()
    )


def _counts(db: Session) -> dict[str, int]:
    pending = db.query(ApprovalRequest).filter(ApprovalRequest.status == "Pending").count()
    inspection = db.query(ApprovalRequest).filter(ApprovalRequest.status == "Inspection Requested").count()
    approved = db.query(ApprovalRequest).filter(ApprovalRequest.status == "Approved").count()
    rejected = db.query(ApprovalRequest).filter(ApprovalRequest.status == "Rejected").count()
    return {
        "pending": pending,
        "inspection_requested": inspection,
        "awaiting_decision": pending + inspection,
        "approved": approved,
        "rejected": rejected,
        "all": pending + inspection + approved + rejected,
    }


@router.get("", summary="List approval requests")
def list_approvals(
    status_filter: Literal["pending", "history", "all", "Pending", "Inspection Requested", "Approved", "Rejected"] | None = Query(default="all", alias="status"),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    query = db.query(ApprovalRequest)
    if status_filter in {"pending", "Pending", "Inspection Requested"}:
        query = query.filter(ApprovalRequest.status.in_(list(PENDING_STATES)))
    elif status_filter == "history":
        query = query.filter(~ApprovalRequest.status.in_(list(PENDING_STATES)))
    elif status_filter in {"Approved", "Rejected"}:
        query = query.filter(ApprovalRequest.status == status_filter)
    rows = query.order_by(ApprovalRequest.created_at.desc(), ApprovalRequest.id.desc()).all()
    # Keep open requests first, then newest first.
    rows.sort(key=lambda a: (0 if a.status in PENDING_STATES else 1, -(a.created_at.timestamp()), -(a.id or 0)))
    return {
        "items": [serialize_approval(a) for a in rows],
        "total": len(rows),
        "counts": _counts(db),
        "viewer_can_decide": user.role == "admin",
        "status_flow": ["Pending", "Inspection Requested", "Approved / Rejected"],
    }


@router.post("", status_code=status.HTTP_201_CREATED, summary="Send a recommendation for human approval")
def create_approval(
    payload: ApprovalCreate,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("business", "retailer", "admin")),
):
    batch = db.get(FoodBatch, payload.batch_id)
    if batch is None:
        raise HTTPException(status_code=404, detail="Food batch not found.")
    if batch.status != "Available":
        raise HTTPException(status_code=409, detail="This batch is already recovered. It cannot be sent for a new approval.")
    existing = _live_pending(db, batch.id)
    if existing is not None:
        raise HTTPException(
            status_code=409,
            detail=f"An approval request (#{existing.id}) is already open for this batch. Wait for an administrator decision.",
        )

    circular = evaluate_circular(batch)
    recommended = circular["recommended_pathway"]
    alternative_pathways = [alt["pathway"] for alt in circular["alternatives"]]
    allowed = {recommended} | set(alternative_pathways)
    chosen = payload.pathway or recommended

    if chosen not in allowed:
        if chosen == "DONATION" and not circular["donation_eligible"]:
            reasons = circular["blocked_reasons"] + circular["review_reasons"]
            raise HTTPException(status_code=409, detail="Donation cannot be requested: " + " ".join(reasons))
        raise HTTPException(
            status_code=400,
            detail=f"{PATHWAY_META[chosen]['label']} is not an allowed pathway for this batch. Allowed: "
            + ", ".join(PATHWAY_META[p]["label"] for p in sorted(allowed)),
        )
    if chosen == "DONATION" and not circular["donation_eligible"]:
        reasons = circular["blocked_reasons"] + circular["review_reasons"]
        raise HTTPException(status_code=409, detail="Donation is blocked by the safety gate: " + " ".join(reasons))

    recipient: Recipient | None = None
    if payload.recipient_id is not None:
        recipient = db.get(Recipient, payload.recipient_id)
        if recipient is None:
            raise HTTPException(status_code=404, detail="Selected recipient was not found.")
    if chosen == "HUMAN_REVIEW":
        if payload.recipient_id is not None:
            raise HTTPException(status_code=400, detail="A human-review escalation does not take a recipient.")
    elif chosen == "DONATION" and recipient is None:
        raise HTTPException(status_code=400, detail="Select an eligible recipient before requesting donation approval.")
    if recipient is not None and chosen != "HUMAN_REVIEW":
        scored = score_recipient(batch, recipient, chosen)
        if scored is None:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"{recipient.name} is not eligible for {PATHWAY_META[chosen]['label']} on this batch. "
                    "Check pathway and category acceptance, operating status, free capacity and cold storage."
                ),
            )

    record = RecoveryRecommendation(
        batch_id=batch.id,
        recommended_pathway=recommended,
        risk_score=circular["risk_score"],
        risk_level=circular["risk_level"],
        reason=circular["reason"],
        alternatives=circular["alternatives"],
        eligibility_status=circular["eligibility_status"],
        factors=circular["factors"],
        human_approval_required=True,
        created_by=user.id,
    )
    db.add(record)
    db.flush()

    approval = ApprovalRequest(
        batch_id=batch.id,
        recommendation_id=record.id,
        recipient_id=recipient.id if recipient else None,
        requested_by=user.id,
        pathway=chosen,
        status="Pending",
        notes=(payload.notes or "").strip() or None,
    )
    db.add(approval)
    db.flush()
    pathway_label = PATHWAY_META[chosen]["label"]
    audit(
        db,
        user,
        "APPROVAL_REQUESTED",
        "approval_request",
        approval.id,
        {
            "batch_id": batch.id,
            "food_name": batch.food_name,
            "batch_code": batch.batch_code,
            "pathway": chosen,
            "recipient_id": recipient.id if recipient else None,
            "recipient_name": recipient.name if recipient else None,
            "risk_score": circular["risk_score"],
            "notes": approval.notes,
        },
    )
    notify(
        db,
        f"Approval needed: {batch.food_name}",
        f"{user.full_name} ({user.organization_name}) sent {batch.batch_code} ({batch.quantity_kg:g} kg) for "
        f"{pathway_label} approval. Risk score {circular['risk_score']:g} ({circular['risk_level']}).",
        severity="warning" if chosen in {"DONATION", "HUMAN_REVIEW"} else "info",
        type="approval_requested",
        batch_id=batch.id,
        audience_role="admin",
    )
    db.commit()
    db.refresh(approval)
    return serialize_approval(approval)


@router.get("/audit", summary="List the audit log (administrators only)")
def audit_log(
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
    admin: User = Depends(require_roles("admin")),
):
    from ..models import AuditLog

    logs = db.query(AuditLog).order_by(AuditLog.created_at.desc(), AuditLog.id.desc()).limit(limit).all()
    return {
        "items": [
            {
                "id": log.id,
                "user_id": log.user_id,
                "action": log.action,
                "entity_type": log.entity_type,
                "entity_id": log.entity_id,
                "details": log.details,
                "created_at": log.created_at,
            }
            for log in logs
        ],
        "total": len(logs),
    }


@router.get("/{approval_id}", summary="Get one approval request with risk, recommendation and recipient detail")
def get_approval(
    approval_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    return serialize_approval(_get_approval(db, approval_id))


@router.post("/{approval_id}/approve", summary="Approve a request (administrator only)")
def approve_request(
    approval_id: int,
    payload: ApprovalDecision | None = None,
    db: Session = Depends(get_db),
    admin: User = Depends(require_roles("admin")),
):
    payload = payload or ApprovalDecision()
    approval = _get_approval(db, approval_id)
    if approval.status not in PENDING_STATES:
        raise HTTPException(status_code=409, detail=f"Request is already {approval.status.lower()} and cannot be approved.")
    batch = approval.batch
    now = datetime.utcnow()
    decider_note = (payload.notes or "").strip() or None
    pathway = approval.pathway
    pathway_label = PATHWAY_META[pathway]["label"]

    if pathway == "HUMAN_REVIEW":
        # Approving an escalation closes the review. It does not move food or record recovery.
        approval.status = "Approved"
        approval.reviewed_by = admin.id
        approval.reviewed_at = now
        approval.decision_notes = decider_note or "Human review completed. Batch remains available for a new recovery decision."
        audit(
            db,
            admin,
            "APPROVAL_APPROVED",
            "approval_request",
            approval.id,
            {
                "batch_id": batch.id,
                "food_name": batch.food_name,
                "batch_code": batch.batch_code,
                "pathway": pathway,
                "review_only": True,
                "decision_notes": approval.decision_notes,
            },
        )
        notify(
            db,
            f"Human review closed: {batch.food_name}",
            f"Administrator {admin.full_name} closed the human-review escalation for {batch.batch_code}. "
            "No recovery was executed. The batch stays available for a new decision.",
            severity="info",
            type="review_closed",
            batch_id=batch.id,
            user_id=approval.requested_by,
        )
        db.commit()
        db.refresh(approval)
        return {**serialize_approval(approval), "transaction": None, "review_only": True}

    if batch.status != "Available":
        raise HTTPException(status_code=409, detail=f"Batch {batch.batch_code} is {batch.status.lower()} and cannot be recovered again.")

    # Re-run the safety gate at decision time. Food may have expired since the request.
    fresh = evaluate_circular(batch)
    if pathway == "DONATION" and not fresh["donation_eligible"]:
        reasons = fresh["blocked_reasons"] + fresh["review_reasons"]
        raise HTTPException(
            status_code=409,
            detail="Approval blocked by the current donation safety gate: " + " ".join(reasons),
        )
    recipient = approval.recipient
    if recipient is not None:
        if recipient.operating_status == "Suspended":
            raise HTTPException(status_code=409, detail=f"{recipient.name} is suspended and cannot receive this batch.")
        if score_recipient(batch, recipient, pathway) is None:
            raise HTTPException(
                status_code=409,
                detail=f"{recipient.name} is no longer eligible (capacity, storage, category or operating status changed).",
            )

    approval.status = "Approved"
    approval.reviewed_by = admin.id
    approval.reviewed_at = now
    approval.decision_notes = decider_note or "Approved after human review of the batch, risk factors and recipient."

    batch.status = "Recovered"
    batch.updated_at = now
    quantity = float(batch.quantity_kg)
    co2 = impact_for_kg(pathway, quantity)
    transaction = RecoveryTransaction(
        batch_id=batch.id,
        recommendation_id=approval.recommendation_id,
        approval_request_id=approval.id,
        recipient_id=recipient.id if recipient else None,
        pathway=pathway,
        quantity_kg=quantity,
        co2_avoided_kg=co2,
        status="Completed",
        completed_at=now,
    )
    db.add(transaction)
    if recipient is not None:
        recipient.current_load_kg = min(recipient.max_capacity_kg, recipient.current_load_kg + quantity)
    db.flush()
    audit(
        db,
        admin,
        "APPROVAL_APPROVED",
        "approval_request",
        approval.id,
        {
            "batch_id": batch.id,
            "food_name": batch.food_name,
            "batch_code": batch.batch_code,
            "pathway": pathway,
            "quantity_kg": quantity,
            "co2_avoided_kg": co2,
            "recipient_id": recipient.id if recipient else None,
            "recipient_name": recipient.name if recipient else None,
            "decision_notes": approval.decision_notes,
            "transaction_id": transaction.id,
        },
    )
    notify(
        db,
        f"Recovery approved: {batch.food_name}",
        f"Administrator {admin.full_name} approved {batch.batch_code} ({quantity:g} kg) for {pathway_label}"
        + (f" with {recipient.name}." if recipient else ".")
        + f" Estimated CO2e avoided: {co2:g} kg.",
        severity="success",
        type="recovery_approved",
        batch_id=batch.id,
    )
    db.commit()
    db.refresh(approval)
    db.refresh(transaction)
    return {
        **serialize_approval(approval),
        "review_only": False,
        "transaction": {
            "id": transaction.id,
            "pathway": transaction.pathway,
            "pathway_label": pathway_label,
            "quantity_kg": transaction.quantity_kg,
            "co2_avoided_kg": transaction.co2_avoided_kg,
            "status": transaction.status,
            "completed_at": transaction.completed_at,
        },
    }


@router.post("/{approval_id}/reject", summary="Reject a request (administrator only)")
def reject_request(
    approval_id: int,
    payload: RejectionDecision,
    db: Session = Depends(get_db),
    admin: User = Depends(require_roles("admin")),
):
    approval = _get_approval(db, approval_id)
    if approval.status not in PENDING_STATES:
        raise HTTPException(status_code=409, detail=f"Request is already {approval.status.lower()} and cannot be rejected.")
    batch = approval.batch
    now = datetime.utcnow()
    approval.status = "Rejected"
    approval.reviewed_by = admin.id
    approval.reviewed_at = now
    approval.decision_notes = payload.notes.strip()
    audit(
        db,
        admin,
        "APPROVAL_REJECTED",
        "approval_request",
        approval.id,
        {
            "batch_id": batch.id,
            "food_name": batch.food_name,
            "batch_code": batch.batch_code,
            "pathway": approval.pathway,
            "decision_notes": approval.decision_notes,
        },
    )
    notify(
        db,
        f"Recovery request rejected: {batch.food_name}",
        f"Administrator {admin.full_name} rejected the {PATHWAY_META[approval.pathway]['label']} request for "
        f"{batch.batch_code}. Reason: {approval.decision_notes}",
        severity="warning",
        type="recovery_rejected",
        batch_id=batch.id,
        user_id=approval.requested_by,
    )
    db.commit()
    db.refresh(approval)
    return serialize_approval(approval)


@router.post("/{approval_id}/inspect", summary="Request additional inspection (administrator only)")
def request_inspection(
    approval_id: int,
    payload: RejectionDecision,
    db: Session = Depends(get_db),
    admin: User = Depends(require_roles("admin")),
):
    approval = _get_approval(db, approval_id)
    if approval.status != "Pending":
        raise HTTPException(status_code=409, detail="Additional inspection can only be requested while a request is Pending.")
    batch = approval.batch
    approval.status = "Inspection Requested"
    approval.reviewed_by = admin.id
    approval.decision_notes = payload.notes.strip()
    audit(
        db,
        admin,
        "INSPECTION_REQUESTED",
        "approval_request",
        approval.id,
        {
            "batch_id": batch.id,
            "food_name": batch.food_name,
            "batch_code": batch.batch_code,
            "pathway": approval.pathway,
            "decision_notes": approval.decision_notes,
        },
    )
    notify(
        db,
        f"Inspection requested: {batch.food_name}",
        f"Administrator {admin.full_name} asked for more inspection of {batch.batch_code} before a decision. "
        f"Note: {approval.decision_notes}",
        severity="warning",
        type="inspection_requested",
        batch_id=batch.id,
        user_id=approval.requested_by,
        audience_role="admin",
    )
    db.commit()
    db.refresh(approval)
    return serialize_approval(approval)
