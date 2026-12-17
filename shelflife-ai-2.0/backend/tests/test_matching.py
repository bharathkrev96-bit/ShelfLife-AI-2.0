"""Unit tests for the recipient matching engine."""
from __future__ import annotations

from datetime import date, timedelta
from types import SimpleNamespace

from app.services.circular_engine import evaluate_circular
from app.services.matching_engine import haversine_km, match_recipients, score_recipient

TODAY = date(2026, 12, 17)


def batch(**overrides):
    defaults = dict(
        id=1,
        food_name="Fresh Tomatoes",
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


def recipient(**overrides):
    defaults = dict(
        id=1,
        name="Hope Food Bank",
        org_type="Food Bank",
        contact_email="hope@example.com",
        phone="+91 80 0000 0000",
        address="Koramangala, Bengaluru",
        latitude=12.9352,
        longitude=77.6245,
        accepted_categories=["Produce", "Bakery", "Dairy"],
        accepted_pathways=["DONATION"],
        required_quantity_kg=30,
        max_capacity_kg=500,
        current_load_kg=100,
        has_cold_storage=True,
        operating_status="Active",
        operating_hours="09:00 - 18:00",
    )
    defaults.update(overrides)
    return SimpleNamespace(**defaults)


def test_haversine_distance_is_realistic():
    km = haversine_km(12.9719, 77.6412, 12.9352, 77.6245)
    assert 3.5 < km < 5.0


def test_well_matched_recipient_scores_high_with_factor_breakdown():
    scored = score_recipient(batch(), recipient(), "DONATION")
    assert scored is not None
    assert 85 <= scored["match_score"] <= 100
    assert set(scored) >= {"match_score", "distance_km", "factors", "reasons", "warnings", "capacity_after_kg"}
    total_factor = sum(item["score"] for item in scored["factors"])
    assert round(total_factor, 1) == scored["match_score"]
    assert {item["key"] for item in scored["factors"]} == {
        "category",
        "pathway",
        "distance",
        "capacity",
        "quantity_need",
        "storage",
        "operating_status",
    }


def test_expired_batch_cannot_match_donation_even_for_accepting_recipient():
    expired = batch(expiry_date=TODAY - timedelta(days=1))
    assert score_recipient(expired, recipient(), "DONATION") is None
    assert match_recipients(expired, "DONATION", [recipient()]) == []


def test_fair_condition_batch_cannot_match_donation():
    fair = batch(condition="Fair")
    assert score_recipient(fair, recipient(), "DONATION") is None


def test_expired_produce_can_match_compost_facility():
    expired = batch(expiry_date=TODAY - timedelta(days=1))
    facility = recipient(
        name="GreenCycle Compost",
        org_type="Composting Facility",
        accepted_pathways=["COMPOST"],
        accepted_categories=["Produce"],
        has_cold_storage=False,
        required_quantity_kg=10,
    )
    match = score_recipient(expired, facility, "COMPOST")
    assert match is not None
    assert match["match_score"] > 70
    assert any("Compost" in reason for reason in match["reasons"])


def test_cold_chain_required_for_chilled_donation():
    cold_item = recipient(has_cold_storage=False, name="Warm Kitchen")
    assert score_recipient(batch(), cold_item, "DONATION") is None
    ambient_batch = batch(storage_type="Ambient", storage_temp_c=20)
    assert score_recipient(ambient_batch, cold_item, "DONATION") is not None


def test_recipient_without_enough_capacity_is_excluded():
    tiny = recipient(max_capacity_kg=120, current_load_kg=100)
    assert score_recipient(batch(), tiny, "DONATION") is None
    roomy = recipient(max_capacity_kg=500, current_load_kg=100)
    assert score_recipient(batch(), roomy, "DONATION") is not None


def test_suspended_and_limited_operating_status():
    suspended = recipient(operating_status="Suspended")
    assert score_recipient(batch(), suspended, "DONATION") is None
    limited = score_recipient(batch(), recipient(operating_status="Limited"), "DONATION")
    active = score_recipient(batch(), recipient(), "DONATION")
    assert limited is not None and active is not None
    assert limited["match_score"] < active["match_score"]
    assert any("limited" in warning.lower() for warning in limited["warnings"])


def test_category_mismatch_is_excluded():
    bakery_only = recipient(accepted_categories=["Bakery"], accepted_pathways=["DONATION", "COMPOST"])
    assert score_recipient(batch(), bakery_only, "DONATION") is None


def test_pathway_not_allowed_for_category_is_excluded():
    facility = recipient(org_type="Biogas Facility", accepted_pathways=["BIOGAS"], accepted_categories=["Produce", "Meat & Seafood"])
    meat_batch = batch(category="Meat & Seafood", storage_temp_c=3)
    assert score_recipient(meat_batch, facility, "BIOGAS") is not None
    # Produce allows biogas, so a bakery-only biogas recipient fails on category; Meat never allows compost.
    compost_meat = recipient(org_type="Composting Facility", accepted_pathways=["COMPOST"], accepted_categories=["Meat & Seafood"])
    assert score_recipient(meat_batch, compost_meat, "COMPOST") is None


def test_ranking_prefers_closer_and_retains_order():
    near = recipient(id=1, name="Near", latitude=12.9725, longitude=77.6420)
    mid = recipient(id=2, name="Mid", latitude=12.9352, longitude=77.6245)
    far = recipient(id=3, name="Far", latitude=13.1007, longitude=77.5963)
    matches = match_recipients(batch(), "DONATION", [far, mid, near])
    assert [m["recipient"].name for m in matches] == ["Near", "Mid", "Far"]
    assert matches[0]["match_score"] >= matches[1]["match_score"] >= matches[2]["match_score"]
    assert matches[0]["distance_km"] < matches[2]["distance_km"]


def test_human_review_has_no_recipient_matches():
    assert match_recipients(batch(), "HUMAN_REVIEW", [recipient()]) == []


def test_batch_without_coordinates_cannot_be_matched():
    no_coords = batch(latitude=None, longitude=None)
    assert score_recipient(no_coords, recipient(), "DONATION") is None


def test_safety_gate_consistent_with_circular_engine():
    expired = batch(expiry_date=TODAY - timedelta(days=2))
    decision = evaluate_circular(expired, today=TODAY)
    assert decision["donation_eligible"] is False
    assert score_recipient(expired, recipient(), "DONATION") is None
    assert score_recipient(expired, recipient(org_type="Composting Facility", accepted_pathways=["COMPOST"], accepted_categories=["Produce"], has_cold_storage=False), "COMPOST") is not None
