"""Unit tests for the rule-based expiry-risk and Circular AI engines."""
from __future__ import annotations

from datetime import date, timedelta
from types import SimpleNamespace

from app.services.circular_engine import evaluate_circular
from app.services.expiry_engine import evaluate_risk

TODAY = date(2026, 12, 17)


def make_batch(**overrides):
    defaults = dict(
        id=1,
        food_name="Test Food",
        category="Produce",
        quantity_kg=45.0,
        storage_type="Refrigerated",
        storage_temp_c=4.0,
        condition="Good",
        received_date=TODAY - timedelta(days=1),
        expiry_date=TODAY + timedelta(days=2),
        latitude=12.9719,
        longitude=77.6412,
    )
    defaults.update(overrides)
    return SimpleNamespace(**defaults)


def factor(result, key):
    return next(item for item in result["factors"] if item["key"] == key)


# ---------------------------------------------------------------------------
# Expiry risk engine
# ---------------------------------------------------------------------------


def test_low_risk_long_shelf_life_batch():
    batch = make_batch(category="Pantry", storage_type="Ambient", storage_temp_c=21, expiry_date=TODAY + timedelta(days=120))
    risk = evaluate_risk(batch, today=TODAY)
    assert risk["score"] < 25
    assert risk["level"] == "Low"
    assert risk["expired"] is False
    assert risk["remaining_days"] == 120
    assert len(risk["factors"]) == 5
    assert factor(risk, "expiry_proximity")["points"] == 1.0


def test_tomato_demo_batch_has_medium_risk_and_explainable_factors():
    risk = evaluate_risk(make_batch(), today=TODAY)
    assert risk["score"] == 44.0
    assert risk["level"] == "Medium"
    assert risk["remaining_days"] == 2
    keys = {f["key"] for f in risk["factors"]}
    assert keys == {"expiry_proximity", "remaining_shelf_life", "storage_temperature", "food_condition", "storage_requirement"}
    assert factor(risk, "expiry_proximity")["points"] == 34.0
    assert factor(risk, "food_condition")["points"] == 4.0
    assert factor(risk, "storage_temperature")["points"] == 0.0
    assert "not a food-safety certificate" in risk["disclaimer"].lower()
    assert risk["immediate_action"]


def test_expired_batch_always_critical_and_explains_expiry():
    batch = make_batch(expiry_date=TODAY - timedelta(days=3))
    risk = evaluate_risk(batch, today=TODAY)
    assert risk["expired"] is True
    assert risk["remaining_days"] == -3
    assert risk["score"] == 100.0
    assert risk["level"] == "Critical"
    assert "Expired 3 day(s) ago" in factor(risk, "expiry_proximity")["detail"]
    assert "Do not offer for human consumption" in risk["immediate_action"]


def test_high_risk_identification_one_day_left_fair_condition():
    batch = make_batch(condition="Fair", expiry_date=TODAY + timedelta(days=1), storage_temp_c=5)
    risk = evaluate_risk(batch, today=TODAY)
    assert risk["score"] >= 60
    assert risk["level"] == "High"


def test_temperature_abuse_raises_score_and_invalid_storage_penalised():
    good = make_batch(category="Dairy", storage_temp_c=3, expiry_date=TODAY + timedelta(days=5))
    abused = make_batch(category="Dairy", storage_type="Ambient", storage_temp_c=24, expiry_date=TODAY + timedelta(days=5))
    good_risk = evaluate_risk(good, today=TODAY)
    abused_risk = evaluate_risk(abused, today=TODAY)
    assert abused_risk["score"] > good_risk["score"] + 20
    assert factor(abused_risk, "storage_requirement")["points"] == 10.0
    assert factor(abused_risk, "storage_temperature")["points"] == 20.0
    assert abused_risk["storage_compliant"] is False
    assert factor(abused_risk, "expiry_proximity")["points"] == factor(good_risk, "expiry_proximity")["points"]


def test_frozen_batch_too_warm_is_penalised():
    risk = evaluate_risk(make_batch(category="Frozen Foods", storage_type="Frozen", storage_temp_c=-10), today=TODAY)
    assert factor(risk, "storage_temperature")["points"] == 16.0
    assert risk["temperature_status"] == "above"


def test_spoiled_condition_can_reach_critical():
    risk = evaluate_risk(make_batch(condition="Spoiled", expiry_date=TODAY + timedelta(days=1), storage_temp_c=7), today=TODAY)
    assert risk["score"] == 100.0
    assert risk["level"] == "Critical"
    assert factor(risk, "food_condition")["points"] == 45.0


# ---------------------------------------------------------------------------
# Circular AI Decision Engine
# ---------------------------------------------------------------------------


def test_eligible_tomatoes_recommend_donation_with_human_approval():
    result = evaluate_circular(make_batch(), today=TODAY)
    assert result["recommended_pathway"] == "DONATION"
    assert result["eligibility_status"] == "Eligible"
    assert result["donation_eligible"] is True
    assert result["risk_score"] == 44.0
    assert result["human_approval_required"] is True
    assert "never approves" in result["human_approval_note"].lower()
    assert result["reason"]
    alternative_ids = {alt["pathway"] for alt in result["alternatives"]}
    assert {"COMPOST", "BIOGAS"} <= alternative_ids
    assert "DONATION" not in alternative_ids
    checks = {c["name"]: c["state"] for c in result["donation_checks"]}
    assert all(state == "pass" for state in checks.values())


def test_expired_food_blocks_donation_and_recommends_compost():
    result = evaluate_circular(make_batch(expiry_date=TODAY - timedelta(days=2)), today=TODAY)
    assert result["eligibility_status"] == "Blocked"
    assert result["donation_eligible"] is False
    assert result["recommended_pathway"] != "DONATION"
    assert result["recommended_pathway"] == "COMPOST"
    assert any("expired" in reason.lower() for reason in result["blocked_reasons"])
    assert "expired" in result["reason"].lower()
    assert all(alt["pathway"] != "DONATION" for alt in result["alternatives"])
    checks = {c["name"]: c["state"] for c in result["donation_checks"]}
    assert checks["Expiry gate"] == "fail"


def test_expired_bakery_good_condition_routes_to_animal_feed_with_conditions():
    batch = make_batch(category="Bakery", storage_type="Ambient", storage_temp_c=20, expiry_date=TODAY - timedelta(days=1))
    result = evaluate_circular(batch, today=TODAY)
    assert result["recommended_pathway"] == "ANIMAL_FEED"
    assert result["donation_eligible"] is False
    assert "local law" in result["reason"].lower()
    assert "approved" in result["reason"].lower()
    alternatives = {alt["pathway"] for alt in result["alternatives"]}
    assert {"COMPOST", "BIOGAS"} <= alternatives
    assert "DONATION" not in alternatives


def test_poor_condition_produce_goes_to_compost_and_blocks_donation():
    batch = make_batch(condition="Poor", expiry_date=TODAY + timedelta(days=2), storage_temp_c=6)
    result = evaluate_circular(batch, today=TODAY)
    assert result["recommended_pathway"] == "COMPOST"
    assert result["donation_eligible"] is False
    assert result["eligibility_status"] == "Blocked"
    assert any("condition" in reason.lower() for reason in result["blocked_reasons"])


def test_spoiled_produce_goes_to_biogas_and_blocks_donation():
    batch = make_batch(condition="Spoiled", expiry_date=TODAY + timedelta(days=1), storage_temp_c=7)
    result = evaluate_circular(batch, today=TODAY)
    assert result["recommended_pathway"] == "BIOGAS"
    assert result["donation_eligible"] is False
    assert result["eligibility_status"] == "Blocked"


def test_meat_never_recommends_compost_or_animal_feed():
    batch = make_batch(category="Meat & Seafood", expiry_date=TODAY - timedelta(days=1), storage_temp_c=3)
    result = evaluate_circular(batch, today=TODAY)
    assert result["recommended_pathway"] == "BIOGAS"
    alternatives = {alt["pathway"] for alt in result["alternatives"]}
    assert "COMPOST" not in alternatives
    assert "ANIMAL_FEED" not in alternatives
    assert "DONATION" not in alternatives


def test_fair_condition_routes_to_human_review_not_donation():
    batch = make_batch(condition="Fair", expiry_date=TODAY + timedelta(days=2), storage_temp_c=4)
    result = evaluate_circular(batch, today=TODAY)
    assert result["recommended_pathway"] == "HUMAN_REVIEW"
    assert result["donation_eligible"] is False
    assert result["eligibility_status"] == "Conditional"
    assert any("inspect" in reason.lower() for reason in result["review_reasons"])
    assert result["human_approval_required"] is True
    assert all(alt["pathway"] != "DONATION" for alt in result["alternatives"])


def test_high_risk_but_otherwise_eligible_routes_to_human_review():
    # One day left, Good condition and valid cold storage: score 56 (High), so review is required.
    batch = make_batch(condition="Good", expiry_date=TODAY + timedelta(days=1), storage_temp_c=4)
    result = evaluate_circular(batch, today=TODAY)
    # 1 day left gives risk 56 (High) -> review, not direct donation.
    assert result["risk_score"] >= 50
    assert result["recommended_pathway"] == "HUMAN_REVIEW"
    assert result["donation_eligible"] is False
    assert result["eligibility_status"] == "Conditional"


def test_expiring_today_blocks_donation():
    batch = make_batch(expiry_date=TODAY, storage_temp_c=4)
    result = evaluate_circular(batch, today=TODAY)
    assert result["donation_eligible"] is False
    assert result["risk"]["expired"] is False
    assert any("expires today" in reason.lower() for reason in result["blocked_reasons"])
    assert result["recommended_pathway"] == "HUMAN_REVIEW"


def test_temperature_abuse_blocks_donation_and_requires_review():
    batch = make_batch(category="Dairy", storage_temp_c=14, expiry_date=TODAY + timedelta(days=3))
    result = evaluate_circular(batch, today=TODAY)
    assert result["donation_eligible"] is False
    assert result["eligibility_status"] == "Blocked"
    assert result["recommended_pathway"] == "HUMAN_REVIEW"
    assert any("temperature" in reason.lower() for reason in result["blocked_reasons"])
    assert {alt["pathway"] for alt in result["alternatives"]} == {"COMPOST", "BIOGAS"}


def test_wrong_storage_type_blocks_donation():
    batch = make_batch(category="Dairy", storage_type="Ambient", storage_temp_c=20, expiry_date=TODAY + timedelta(days=5))
    result = evaluate_circular(batch, today=TODAY)
    assert result["donation_eligible"] is False
    assert any("storage" in reason.lower() for reason in result["blocked_reasons"])


def test_every_decision_has_alternatives_except_when_category_has_none():
    # Meat has only Biogas as a non-donation recovery pathway; a Fair-condition meat batch routes to review with Biogas listed.
    batch = make_batch(category="Meat & Seafood", expiry_date=TODAY + timedelta(days=2), storage_temp_c=3, condition="Fair")
    result = evaluate_circular(batch, today=TODAY)
    assert result["recommended_pathway"] == "HUMAN_REVIEW"
    assert [alt["pathway"] for alt in result["alternatives"]] == ["BIOGAS"]
    assert set(result) >= {
        "recommended_pathway",
        "risk_score",
        "reason",
        "alternatives",
        "eligibility_status",
        "human_approval_required",
    }
