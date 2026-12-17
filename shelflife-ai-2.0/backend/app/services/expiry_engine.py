"""Explainable expiry-risk scoring engine (rule-based, not machine learning)."""
from __future__ import annotations

from datetime import date
from typing import Any

from .rules import (
    CONDITION_POINTS,
    CONDITIONS,
    RISK_DISCLAIMER,
    STORAGE_TYPES,
    get_category_rule,
    risk_level_for,
)


def _expiry_points(remaining_days: int) -> float:
    if remaining_days < 0:
        return 60.0
    if remaining_days == 0:
        return 50.0
    if remaining_days == 1:
        return 42.0
    if remaining_days == 2:
        return 34.0
    if remaining_days == 3:
        return 27.0
    if remaining_days == 4:
        return 21.0
    if remaining_days == 5:
        return 17.0
    if remaining_days <= 7:
        return 10.0
    if remaining_days <= 14:
        return 4.0
    return 1.0


def _ratio_points(remaining_days: int, typical_shelf_life: int) -> float:
    if remaining_days < 0:
        return 20.0
    ratio = remaining_days / max(typical_shelf_life, 1)
    if ratio < 0.1:
        return 15.0
    if ratio < 0.25:
        return 10.0
    if ratio < 0.4:
        return 6.0
    if ratio < 0.6:
        return 3.0
    return 1.0


def _temperature_points(temp_c: float, low: float, high: float) -> tuple[float, str]:
    if temp_c < low:
        deviation = low - temp_c
        if deviation <= 2:
            return 4.0, "below"
        if deviation <= 5:
            return 9.0, "below"
        return 16.0, "below"
    if temp_c > high:
        deviation = temp_c - high
        if deviation <= 2:
            return 5.0, "above"
        if deviation <= 5:
            return 10.0, "above"
        if deviation <= 10:
            return 16.0, "above"
        return 20.0, "above"
    return 0.0, "within"


def _impact(points: float, max_points: float) -> str:
    if points <= 0:
        return "none"
    ratio = points / max_points
    if ratio >= 0.6:
        return "high"
    if ratio >= 0.3:
        return "medium"
    return "low"


def _signed(value: float) -> str:
    return f"{value:+g} C"


def evaluate_risk(batch: Any, today: date | None = None) -> dict[str, Any]:
    """Score a batch from 0 (low risk) to 100 (critical risk).

    ``batch`` needs the attributes of FoodBatch (or any object with the same
    fields). ``today`` can be injected by tests for deterministic results.
    """
    today = today or date.today()
    rule = get_category_rule(batch.category)
    remaining_days = (batch.expiry_date - today).days
    expired = remaining_days < 0
    temp_c = float(batch.storage_temp_c)
    storage_type = batch.storage_type
    condition = batch.condition

    # 1. Expiry proximity
    expiry_pts = _expiry_points(remaining_days)
    if expired:
        expiry_detail = f"Expired {abs(remaining_days)} day(s) ago."
    elif remaining_days == 0:
        expiry_detail = "Expires today."
    else:
        expiry_detail = f"{remaining_days} day(s) remain before the expiry date."

    # 2. Remaining shelf life relative to the category norm
    ratio_pts = _ratio_points(remaining_days, rule.typical_shelf_life_days)
    ratio = remaining_days / max(rule.typical_shelf_life_days, 1)
    ratio_detail = (
        f"Remaining life is {max(remaining_days, 0)} day(s), about {round(max(ratio, 0) * 100)}% "
        f"of the typical {rule.typical_shelf_life_days}-day shelf life for {batch.category}."
    )

    # 3. Storage temperature against the range for the selected storage type
    storage_compliant = storage_type in rule.allowed_storage and storage_type in rule.temperature_ranges
    if storage_type in rule.temperature_ranges:
        low, high = rule.temperature_ranges[storage_type]
    else:
        # Fall back to the category's first listed (preferred) storage range.
        low, high = next(iter(rule.temperature_ranges.values()))
    temp_pts, position = _temperature_points(temp_c, low, high)
    if position == "within":
        temp_detail = f"{temp_c:g} C is inside the {low:g} to {high:g} C range for {storage_type.lower()} storage."
    elif position == "above":
        temp_detail = (
            f"{temp_c:g} C is {temp_c - high:g} C above the {high:g} C limit for "
            f"{storage_type.lower()} storage (acceptable {low:g} to {high:g} C)."
        )
    else:
        temp_detail = (
            f"{temp_c:g} C is {low - temp_c:g} C below the {low:g} C limit for "
            f"{storage_type.lower()} storage (acceptable {low:g} to {high:g} C)."
        )

    # 4. Observed condition
    condition_pts = CONDITION_POINTS.get(condition, 24.0)
    condition_notes = {
        "Excellent": "Condition is Excellent. No visible quality concern was recorded.",
        "Good": "Condition is Good. Minor quality points were added as a precaution.",
        "Fair": "Condition is Fair. A human must inspect the batch before donation.",
        "Poor": "Condition is Poor. Donation is blocked; alternative recovery must be assessed.",
        "Spoiled": "Condition is Spoiled. Human consumption is blocked immediately.",
    }
    condition_detail = condition_notes.get(condition, "Condition is outside the standard list.")

    # 5. Storage requirement mismatch
    mismatch_pts = 0.0 if storage_compliant else 10.0
    mismatch_detail = (
        f"{storage_type} storage matches the category requirement."
        if storage_compliant
        else f"{storage_type} storage is not an allowed storage method for {batch.category}. "
        f"Allowed: {', '.join(rule.allowed_storage)}."
    )

    factors = [
        {
            "key": "expiry_proximity",
            "label": "Expiry proximity",
            "points": expiry_pts,
            "max_points": 60.0,
            "impact": _impact(expiry_pts, 60.0),
            "detail": expiry_detail,
        },
        {
            "key": "remaining_shelf_life",
            "label": "Remaining shelf life",
            "points": ratio_pts,
            "max_points": 20.0,
            "impact": _impact(ratio_pts, 20.0),
            "detail": ratio_detail,
        },
        {
            "key": "storage_temperature",
            "label": "Storage temperature",
            "points": temp_pts,
            "max_points": 20.0,
            "impact": _impact(temp_pts, 20.0),
            "detail": temp_detail,
        },
        {
            "key": "food_condition",
            "label": "Food condition",
            "points": condition_pts,
            "max_points": 45.0,
            "impact": _impact(condition_pts, 45.0),
            "detail": condition_detail,
        },
        {
            "key": "storage_requirement",
            "label": "Storage requirement",
            "points": mismatch_pts,
            "max_points": 10.0,
            "impact": _impact(mismatch_pts, 10.0),
            "detail": mismatch_detail,
        },
    ]

    raw_score = sum(f["points"] for f in factors)
    score = round(min(100.0, max(0.0, raw_score)), 1)
    # Expired batches are always Critical regardless of arithmetic.
    if expired:
        score = 100.0
    level = risk_level_for(score)

    if expired:
        action = "Do not offer for human consumption. Quarantine the batch and run the Circular AI engine for alternative recovery."
    elif level == "Critical":
        action = "Quarantine the batch and send it to a human reviewer immediately."
    elif level == "High":
        action = "Run the Circular AI engine now. Human review is required before any recovery action."
    elif level == "Medium":
        action = "Prioritise recovery. Run the Circular AI engine and request approval early."
    else:
        action = "Monitor the batch and list it for recovery before the risk rises."

    return {
        "batch_id": getattr(batch, "id", None),
        "score": score,
        "level": level,
        "remaining_days": remaining_days,
        "expired": expired,
        "category": batch.category,
        "typical_shelf_life_days": rule.typical_shelf_life_days,
        "storage_requirement": f"{storage_type} ({low:g} to {high:g} C)",
        "storage_compliant": storage_compliant,
        "temperature_status": position,
        "temperature_points": temp_pts,
        "temperature_range": [low, high],
        "signed_temperature_delta": _signed(
            temp_c - high if position == "above" else (temp_c - low if position == "below" else 0.0)
        ),
        "condition": condition,
        "factors": factors,
        "immediate_action": action,
        "explanation": (
            f"Rule-based risk score {score:g} of 100 ({level}). "
            + " ".join(f"{f['label']}: {f['detail']}" for f in factors if f["points"] > 0)
        ),
        "disclaimer": RISK_DISCLAIMER,
    }


def validate_batch_inputs(category: str, storage_type: str, condition: str) -> list[str]:
    """Return validation messages for values outside the configured rule set."""
    errors: list[str] = []
    from .rules import CATEGORY_RULES

    if category not in CATEGORY_RULES:
        errors.append(f"Unknown category '{category}'. Allowed: {', '.join(CATEGORY_RULES)}.")
    if storage_type not in STORAGE_TYPES:
        errors.append(f"Unknown storage type '{storage_type}'. Allowed: {', '.join(STORAGE_TYPES)}.")
    if condition not in CONDITIONS:
        errors.append(f"Unknown condition '{condition}'. Allowed: {', '.join(CONDITIONS)}.")
    return errors
