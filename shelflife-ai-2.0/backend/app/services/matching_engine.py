"""Recipient matching engine.

Safety first: matching only ranks recipients for a pathway the Circular AI
engine already permits. It never overrides expiry, condition or storage blocks.
"""
from __future__ import annotations

import math
from typing import Any

from .circular_engine import evaluate_circular
from .rules import NON_REVIEW_PATHWAYS, PATHWAY_META, allowed_recovery_pathways


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    radius = 6371.0088
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)
    a = math.sin(d_phi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2) ** 2
    return 2 * radius * math.asin(min(1.0, math.sqrt(a)))


def _factor(key: str, label: str, score: float, max_score: float, detail: str) -> dict[str, Any]:
    return {"key": key, "label": label, "score": round(score, 1), "max_score": max_score, "detail": detail}


def score_recipient(batch: Any, recipient: Any, pathway: str) -> dict[str, Any] | None:
    """Return a scored match, or None when the recipient is not eligible."""
    if pathway not in NON_REVIEW_PATHWAYS:
        return None
    if pathway not in allowed_recovery_pathways(batch.category):
        return None
    if pathway == "DONATION":
        # Matching must never override the donation safety gate.
        circular = evaluate_circular(batch)
        if not circular["donation_eligible"]:
            return None
    if pathway not in (recipient.accepted_pathways or []):
        return None
    if batch.category not in (recipient.accepted_categories or []):
        return None
    if recipient.operating_status not in {"Active", "Limited"}:
        return None
    if batch.latitude is None or batch.longitude is None:
        return None

    quantity = float(batch.quantity_kg)
    available = max(0.0, float(recipient.max_capacity_kg) - float(recipient.current_load_kg))
    if available < quantity:
        return None

    needs_cold = pathway == "DONATION" and batch.storage_type in {"Refrigerated", "Frozen"}
    if needs_cold and not recipient.has_cold_storage:
        return None

    distance = haversine_km(batch.latitude, batch.longitude, recipient.latitude, recipient.longitude)
    distance_score = 25.0 * max(0.0, 1.0 - distance / 60.0)
    capacity_ratio = available / quantity
    capacity_score = 15.0 * min(1.0, capacity_ratio / 2.0)
    required = max(0.0, float(recipient.required_quantity_kg or 0.0))
    if required <= 0 or required <= quantity:
        need_score = 10.0
        need_detail = (
            f"Batch meets the recipient's stated need of {required:g} kg."
            if required > 0
            else "Recipient has no minimum quantity requirement."
        )
    else:
        need_score = 10.0 * max(0.0, 1.0 - (required - quantity) / required)
        need_detail = f"Batch covers {round(quantity / required * 100)}% of the stated {required:g} kg need."

    storage_score = 5.0  # compatibility is a hard filter above; passing gets full credit
    if pathway == "DONATION" and needs_cold:
        storage_detail = "Cold storage confirmed for this chilled or frozen batch."
    elif pathway == "DONATION":
        storage_detail = "Ambient storage is compatible with this batch."
    else:
        storage_detail = "Storage check does not restrict this organic recovery pathway."

    if recipient.operating_status == "Active":
        status_score = 5.0
        status_detail = "Operating normally."
    else:
        status_score = 2.0
        status_detail = "Operating with limited capacity - confirm availability before dispatch."

    factors = [
        _factor("category", "Category acceptance", 20.0, 20.0, f"Accepts {batch.category}."),
        _factor("pathway", "Pathway acceptance", 20.0, 20.0, f"Accepts {PATHWAY_META[pathway]['label']} batches."),
        _factor(
            "distance",
            "Distance",
            distance_score,
            25.0,
            f"{distance:.1f} km away. Score falls to zero at 60 km.",
        ),
        _factor(
            "capacity",
            "Available capacity",
            capacity_score,
            15.0,
            f"{available:g} kg free; {round(capacity_ratio * 100)}% of batch size available.",
        ),
        _factor("quantity_need", "Quantity fit", need_score, 10.0, need_detail),
        _factor("storage", "Storage compatibility", storage_score, 5.0, storage_detail),
        _factor("operating_status", "Operating status", status_score, 5.0, status_detail),
    ]
    total = round(sum(item["score"] for item in factors), 1)
    warnings: list[str] = []
    if recipient.operating_status == "Limited":
        warnings.append("Recipient is operating with limited capacity. Confirm the pickup slot before approval.")
    if distance > 45:
        warnings.append("Long transport distance. Check cold-chain and pickup feasibility.")
    if not (pathway == "DONATION" and needs_cold) and pathway == "DONATION" and batch.storage_type == "Ambient":
        pass
    if pathway == "ANIMAL_FEED":
        warnings.append("Animal feed is allowed only where local law permits it and the operator is approved.")
    if need_score < 10:
        warnings.append("Batch is smaller than the recipient's stated quantity requirement.")

    reasons: list[str] = [
        f"Accepts {batch.category} and the {PATHWAY_META[pathway]['label']} pathway.",
        f"{distance:.1f} km from the pickup location.",
        f"{available:g} kg of free capacity.",
        need_detail,
    ]
    if pathway == "DONATION" and needs_cold:
        reasons.append("Cold storage is available.")
    return {
        "match_score": total,
        "distance_km": round(distance, 1),
        "factors": factors,
        "reasons": reasons,
        "warnings": warnings,
        "capacity_after_kg": round(available - quantity, 1),
    }


def match_recipients(batch: Any, pathway: str, recipients: list[Any], limit: int = 6) -> list[dict[str, Any]]:
    matches: list[dict[str, Any]] = []
    for recipient in recipients:
        scored = score_recipient(batch, recipient, pathway)
        if scored is not None:
            matches.append({"recipient": recipient, **scored})
    matches.sort(key=lambda item: (-item["match_score"], item["distance_km"]))
    return matches[:limit]


def explain_no_matches(batch: Any, pathway: str, recipients: list[Any]) -> str:
    if pathway == "HUMAN_REVIEW":
        return "Human review has no recipient to match. Clear or choose an approved recovery pathway first."
    if pathway not in allowed_recovery_pathways(batch.category):
        return f"The configured rules for {batch.category} do not allow the {PATHWAY_META[pathway]['label']} pathway."
    if batch.latitude is None or batch.longitude is None:
        return "This batch has no map coordinates, so distance-based matching is unavailable."
    available_count = sum(1 for r in recipients if r.operating_status in {"Active", "Limited"})
    return (
        f"No eligible recipient is currently available for {PATHWAY_META[pathway]['label']} with the needed "
        f"category acceptance, free capacity and storage compatibility. ({available_count} recipients are operating.)"
    )
