"""Circular AI Decision Engine.

Evaluates expiry, condition, storage and configured category eligibility, then
recommends the safest recovery pathway. It never executes a recovery action and
never auto-approves a donation. Every result needs human approval.
"""
from __future__ import annotations

from datetime import date
from typing import Any

from .expiry_engine import evaluate_risk
from .rules import (
    DONATION_MAX_RISK,
    NON_REVIEW_PATHWAYS,
    PATHWAY_META,
    RISK_DISCLAIMER,
    allowed_recovery_pathways,
    get_category_rule,
)

HUMAN_APPROVAL_NOTE = (
    "A human must review and approve this recommendation before any handover, dispatch "
    "or processing. The system never approves or executes a recovery action by itself."
)

_ALTERNATIVE_NOTES = {
    "DONATION": "Only if a reviewer clears the batch for human consumption and a recipient accepts it.",
    "COMPOST": "Suitable organic material can be sent to an approved composting facility.",
    "BIOGAS": "Suitable organic material can be processed at an approved biogas facility.",
    "ANIMAL_FEED": "Only where local law permits it and an approved operator accepts this category and condition.",
}


def _alternative(pathway: str) -> dict[str, str]:
    return {
        "pathway": pathway,
        "label": PATHWAY_META[pathway]["label"],
        "note": _ALTERNATIVE_NOTES[pathway],
    }


def _eligibility_label(status: str) -> str:
    return {
        "Eligible": "Eligible for donation",
        "Conditional": "Conditional - human review needed",
        "Blocked": "Donation blocked",
    }.get(status, status)


def evaluate_circular(batch: Any, today: date | None = None) -> dict[str, Any]:
    """Return an explainable circular recovery recommendation for a batch."""
    today = today or date.today()
    risk = evaluate_risk(batch, today=today)
    rule = get_category_rule(batch.category)
    score = float(risk["score"])
    remaining_days = int(risk["remaining_days"])
    condition = batch.condition
    expired = bool(risk["expired"])
    storage_ok = bool(risk["storage_compliant"])
    temp_major = float(risk["temperature_points"]) >= 16.0

    hard_blocks: list[str] = []
    review_reasons: list[str] = []

    # ---- Donation eligibility checks -------------------------------------
    if not rule.donation_allowed:
        hard_blocks.append(f"The configured rules do not allow donation for {batch.category}.")
    if expired:
        hard_blocks.append(f"The batch expired {abs(remaining_days)} day(s) ago. Expired food is blocked from donation.")
    elif remaining_days == 0:
        hard_blocks.append("The batch expires today. No time remains for safe donation, transport and use.")
    if condition == "Fair":
        review_reasons.append("Condition is Fair. A human must inspect the batch before it can be donated.")
    elif condition in {"Poor", "Spoiled"}:
        hard_blocks.append(f"Condition is {condition}. The configured condition checks block donation.")
    if not storage_ok:
        hard_blocks.append(
            f"{batch.storage_type} storage does not meet the storage requirement for {batch.category}."
        )
    if temp_major:
        hard_blocks.append(
            f"Storage temperature {batch.storage_temp_c:g} C is outside the safe tolerance around the "
            f"required range ({risk['temperature_range'][0]:g} to {risk['temperature_range'][1]:g} C)."
        )
    if score > DONATION_MAX_RISK and not hard_blocks:
        review_reasons.append(
            f"The rule-based risk score is {score:g} ({risk['level']}), at or above the configured "
            f"donation threshold of {DONATION_MAX_RISK + 0.1:g}. A reviewer must clear the batch before donation."
        )
    elif score > DONATION_MAX_RISK:
        # Risk still matters even when another check already blocks donation.
        review_reasons.append(f"The rule-based risk score is {score:g} ({risk['level']}).")

    if hard_blocks:
        eligibility_status = "Blocked"
    elif review_reasons:
        eligibility_status = "Conditional"
    else:
        eligibility_status = "Eligible"
    donation_eligible = eligibility_status == "Eligible"

    # Donation check list for the UI (pass / review / fail).
    def check(name: str, state: str, detail: str) -> dict[str, str]:
        return {"name": name, "state": state, "detail": detail}

    checks: list[dict[str, str]] = [
        check(
            "Expiry gate",
            "fail" if (expired or remaining_days == 0) else "pass",
            "Expired or expiring today - donation blocked." if (expired or remaining_days == 0) else f"{remaining_days} day(s) of shelf life remain.",
        ),
        check(
            "Condition check",
            "fail" if condition in {"Poor", "Spoiled"} else ("review" if condition == "Fair" else "pass"),
            f"Recorded condition: {condition}.",
        ),
        check(
            "Storage requirement",
            "pass" if storage_ok else "fail",
            f"{batch.storage_type} storage for {batch.category}.",
        ),
        check(
            "Temperature tolerance",
            "fail" if temp_major else "pass",
            f"{batch.storage_temp_c:g} C recorded; allowed {risk['temperature_range'][0]:g} to {risk['temperature_range'][1]:g} C.",
        ),
        check(
            "Risk threshold",
            "review" if score > DONATION_MAX_RISK else "pass",
            f"Score {score:g} ({risk['level']}); donation needs a score of {DONATION_MAX_RISK + 0.1:g} or lower.",
        ),
        check(
            "Category eligibility",
            "pass" if rule.donation_allowed else "fail",
            f"{batch.category} is {'eligible' if rule.donation_allowed else 'not eligible'} for donation under the configured rules.",
        ),
    ]

    non_donation_allowed = [p for p in ("COMPOST", "BIOGAS", "ANIMAL_FEED") if rule is not None and (
        (p == "COMPOST" and rule.compost_allowed)
        or (p == "BIOGAS" and rule.biogas_allowed)
        or (p == "ANIMAL_FEED" and rule.animal_feed_allowed)
    )]

    # ---- Pathway decision tree -------------------------------------------
    alternatives: list[str] = []
    if donation_eligible:
        recommended = "DONATION"
        alternatives = list(non_donation_allowed)
        reason = (
            f"Donation checks passed. {remaining_days} day(s) of shelf life remain, condition is "
            f"{condition}, storage meets the category requirement, and the rule-based risk score is "
            f"{score:g} ({risk['level']}). Donation is recommended to an eligible recipient, subject to "
            f"administrator approval and the recipient's own fitness check at handover."
        )
    elif expired or condition in {"Poor", "Spoiled"}:
        if (
            expired
            and condition in {"Excellent", "Good"}
            and rule.animal_feed_allowed
            and "ANIMAL_FEED" in non_donation_allowed
        ):
            recommended = "ANIMAL_FEED"
            alternatives = [p for p in non_donation_allowed if p != recommended]
            reason = (
                f"Donation is blocked because the batch expired {abs(remaining_days)} day(s) ago. "
                f"{batch.category} in {condition} condition may be suitable for animal feed only where "
                f"local law permits it and an approved animal-feed operator accepts it. "
                f"{' and '.join(PATHWAY_META[p]['label'] for p in alternatives) or 'No other pathway'} "
                f"{'are' if len(alternatives) != 1 else 'is'} recorded as fallback options. A human must approve this route."
            )
        elif condition == "Spoiled":
            if rule.biogas_allowed:
                recommended = "BIOGAS"
            elif rule.compost_allowed:
                recommended = "COMPOST"
            else:
                recommended = "HUMAN_REVIEW"
            alternatives = [p for p in non_donation_allowed if p != recommended]
            reason = (
                f"Donation is blocked and condition is Spoiled. The batch is routed to "
                f"{PATHWAY_META[recommended]['label'].upper()} under the configured category rules. "
                f"Handle as organic material only through an approved facility."
            )
        else:
            if rule.compost_allowed:
                recommended = "COMPOST"
            elif rule.biogas_allowed:
                recommended = "BIOGAS"
            elif rule.animal_feed_allowed and condition in {"Excellent", "Good"}:
                recommended = "ANIMAL_FEED"
            else:
                recommended = "HUMAN_REVIEW"
            alternatives = [p for p in non_donation_allowed if p != recommended]
            blocker = hard_blocks[0] if hard_blocks else "donation checks failed"
            reason = (
                f"Donation is blocked: {blocker} The configured category rules make "
                f"{PATHWAY_META[recommended]['label'].upper()} the preferred alternative recovery pathway. "
                f"Human approval is required before release."
            )
    else:
        # Not expired / poor / spoiled, so the remaining cases need a person.
        recommended = "HUMAN_REVIEW"
        alternatives = list(non_donation_allowed)
        blockers = hard_blocks + review_reasons
        review_text = " ".join(blockers) if blockers else "The donation checks did not pass."
        if not storage_ok or temp_major:
            detail = " Storage or temperature conditions fall outside the donation tolerance."
        else:
            detail = ""
        reason = (
            f"{review_text}{detail} The batch is routed to human review. After inspection, a reviewer may "
            f"clear donation or choose an approved alternative: "
            f"{', '.join(PATHWAY_META[p]['label'] for p in alternatives) if alternatives else 'no alternative pathway is enabled for this category'}."
        )

    if recommended == "HUMAN_REVIEW":
        alternatives = [p for p in alternatives if p != "HUMAN_REVIEW"]

    # Keep only pathways the configured category rules allow.
    allowed = set(allowed_recovery_pathways(batch.category))
    alternatives = [p for p in alternatives if p in allowed and p != recommended and p in NON_REVIEW_PATHWAYS]

    return {
        "batch_id": getattr(batch, "id", None),
        "recommended_pathway": recommended,
        "pathway_label": PATHWAY_META[recommended]["label"],
        "risk": risk,
        "risk_score": score,
        "risk_level": risk["level"],
        "reason": reason,
        "alternatives": [_alternative(p) for p in alternatives],
        "eligibility_status": eligibility_status,
        "eligibility_label": _eligibility_label(eligibility_status),
        "donation_eligible": donation_eligible,
        "donation_checks": checks,
        "blocked_reasons": hard_blocks,
        "review_reasons": review_reasons,
        "human_approval_required": True,
        "human_approval_note": HUMAN_APPROVAL_NOTE,
        "factors": risk["factors"],
        "disclaimer": RISK_DISCLAIMER,
    }
