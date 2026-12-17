"""API integration tests, including the exact hackathon demo scenario."""
from __future__ import annotations

import itertools
from datetime import date, timedelta

import pytest

def batch_payload(**overrides):
    """A fresh, donation-eligible Produce batch by default."""
    today = date.today()
    payload = {
        "food_name": "Fresh Tomatoes",
        "category": "Produce",
        "quantity_kg": 45,
        "storage_type": "Refrigerated",
        "storage_temp_c": 4,
        "condition": "Good",
        "received_date": (today - timedelta(days=1)).isoformat(),
        "expiry_date": (today + timedelta(days=2)).isoformat(),
        "location": "Indiranagar, Bengaluru 560038",
        "latitude": 12.9719,
        "longitude": 77.6412,
        "supplier": "Local Farm Collective",
    }
    payload.update(overrides)
    return payload


DEMO = {
    "admin": ("admin@shelflife.ai", "Admin@123"),
    "business": ("business@shelflife.ai", "Demo@123"),
    "retailer": ("retail@shelflife.ai", "Demo@123"),
    "ngo": ("ngo@shelflife.ai", "Demo@123"),
}


def demo_headers(client, login, role):
    email, password = DEMO[role]
    return login(client, email, password)


def register(client, role="business", email=None, password="Passw0rd1", **extra):
    counter = next(_COUNTER)
    body = {
        "full_name": extra.pop("full_name", "Test Partner"),
        "organization_name": extra.pop("organization_name", "Test Organization"),
        "email": email or f"{role}{counter}@example.com",
        "password": password,
        "role": role,
    }
    body.update(extra)
    response = client.post("/api/auth/register", json=body)
    return response


_COUNTER = itertools.count(1)


# ---------------------------------------------------------------------------
# Authentication and authorization
# ---------------------------------------------------------------------------


def test_auth_register_login_me_and_role_restrictions(client, create_user, login):
    assert client.get("/api/dashboard/summary").status_code == 401
    assert client.get("/api/batches").status_code == 401

    bad_email = register(client, email="not-an-email")
    assert bad_email.status_code == 422
    weak_password = register(client, password="onlyletters")
    assert weak_password.status_code == 422
    admin_self_register = register(client, role="admin")
    assert admin_self_register.status_code == 422

    created = register(client, role="business", email="owner@example.com", password="Strong123")
    assert created.status_code == 201, created.text
    data = created.json()
    assert data["token_type"] == "bearer"
    assert data["user"]["role"] == "business"
    assert "password" not in data["user"] and "password_hash" not in data["user"]

    duplicate = register(client, role="business", email="owner@example.com")
    assert duplicate.status_code == 409

    assert client.post("/api/auth/login", json={"email": "owner@example.com", "password": "Wrong1234"}).status_code == 401
    headers = login(client, "owner@example.com", "Strong123")
    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["user"]["email"] == "owner@example.com"

    create_user(role="admin", email="boss@example.com")
    ngo_headers = login_for_new(client, "ngo", "helpline@example.com")
    assert client.post("/api/batches", json=batch_payload(), headers=ngo_headers).status_code == 403

    # A non-admin cannot call any decision endpoint.
    admin_headers = login(client, "boss@example.com", "Passw0rd1")
    assert client.post("/api/approvals/999/approve", headers=headers).status_code == 403
    assert client.post("/api/approvals/999/reject", json={"notes": "no"}, headers=headers).status_code == 403
    assert client.post("/api/approvals/999/inspect", json={"notes": "check it"}, headers=headers).status_code == 403
    assert client.get("/api/approvals/audit", headers=headers).status_code == 403
    assert client.get("/api/approvals/audit", headers=admin_headers).status_code == 200


def login_for_new(client, role, email, password="Passw0rd1"):
    response = register(client, role=role, email=email, password=password)
    assert response.status_code == 201, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


# ---------------------------------------------------------------------------
# Seeded dashboard, impact and landing statistics
# ---------------------------------------------------------------------------


def test_seeded_dashboard_metrics_and_chart_data(seeded_client, login):
    client = seeded_client
    headers = demo_headers(client, login, "business")
    response = client.get("/api/dashboard/summary", headers=headers)
    assert response.status_code == 200
    summary = response.json()
    metrics = summary["metrics"]

    assert metrics["total_batches"] == 33
    assert metrics["active_batches"] == 21
    assert metrics["total_surplus_kg"] == 571.0
    assert metrics["food_saved_kg"] == 467.0
    assert metrics["food_waste_prevented_kg"] == 491.0
    assert metrics["co2_avoided_kg"] == 1107.4
    assert metrics["pending_donations"] == 3
    assert metrics["pending_approvals"] == 5
    assert metrics["high_risk_batches"] == 5
    assert metrics["active_recipients"] == 10
    assert metrics["recovery_success_rate"] == round(491.0 / (491.0 + 571.0) * 100, 1)

    assert len(summary["trend"]) == 8
    assert sum(item["recovered_kg"] for item in summary["trend"]) == 491.0
    assert sum(item["count"] for item in summary["risk_distribution"]) == 21
    assert {item["level"] for item in summary["risk_distribution"]} == {"Low", "Medium", "High", "Critical"}
    assert sum(item["quantity_kg"] for item in summary["pathway_distribution"]) == 491.0
    assert summary["urgent_batches"]
    scores = [b["risk_score"] for b in summary["urgent_batches"]]
    assert scores == sorted(scores, reverse=True)
    assert all(b["risk_level"] in {"High", "Critical"} for b in summary["urgent_batches"])
    assert any(a["action"] == "APPROVAL_REQUESTED" for a in summary["recent_activities"])
    assert summary["system_status"]["overall"] == "Operational"
    assert all(service["status"] for service in summary["system_status"]["services"])
    assert "not a food-safety certificate" in summary["disclaimers"]["risk"].lower()

    # Landing statistics come from the same live data.
    public = client.get("/api/public/stats")
    assert public.status_code == 200
    stats = public.json()
    assert stats["batches_logged"] == 33
    assert stats["food_diverted_kg"] == 491.0
    assert stats["co2_avoided_kg"] == 1107.4
    assert stats["active_recipients"] == 12  # Active + Limited recipients
    assert stats["recovery_rate_percent"] == round(491.0 / (491.0 + 571.0) * 100, 1)

    inventory = client.get("/api/batches", headers=headers).json()
    assert inventory["inventory_total"] == 33
    assert inventory["total"] == 33
    assert client.get("/api/health").json()["status"] == "ok"


def test_impact_calculations_and_methodology_labels(seeded_client, login):
    client = seeded_client
    headers = demo_headers(client, login, "admin")
    response = client.get("/api/analytics/impact", headers=headers)
    assert response.status_code == 200
    data = response.json()
    totals = data["totals"]

    assert totals["donation_kg"] == 410.0
    assert totals["animal_feed_kg"] == 57.0
    assert totals["compost_kg"] == 14.0
    assert totals["biogas_kg"] == 10.0
    assert totals["total_diverted_kg"] == 491.0
    assert totals["food_saved_kg"] == 467.0
    assert totals["food_saved_kg"] == totals["donation_kg"] + totals["animal_feed_kg"]
    assert totals["recovery_events"] == 12
    assert totals["co2_avoided_kg"] == 1107.4

    comparison = {row["pathway"]: row for row in data["pathway_comparison"]}
    assert set(comparison) == {"DONATION", "COMPOST", "BIOGAS", "ANIMAL_FEED"}
    assert comparison["DONATION"]["co2_avoided_kg"] == pytest.approx(410.0 * 2.5)
    assert comparison["ANIMAL_FEED"]["co2_avoided_kg"] == pytest.approx(57.0 * 1.2)
    assert comparison["COMPOST"]["co2_avoided_kg"] == pytest.approx(14.0 * 0.5)
    assert comparison["BIOGAS"]["co2_avoided_kg"] == pytest.approx(10.0 * 0.7)
    assert round(sum(row["share_percent"] for row in data["pathway_comparison"]), 0) == 100.0

    assert len(data["weekly_trend"]) == 8
    assert sum(row["total_kg"] for row in data["weekly_trend"]) == 491.0
    assert all({"donation_kg", "animal_feed_kg", "compost_kg", "biogas_kg", "total_kg", "co2_avoided_kg"} <= set(row) for row in data["weekly_trend"])
    assert len(data["monthly_trend"]) == 6
    assert sum(row["total_kg"] for row in data["monthly_trend"]) == 491.0

    methodology = data["methodology"]
    assert len(methodology["factors"]) == 4
    assert all(factor["is_estimate"] is True for factor in methodology["factors"])
    assert "not independently verified" in methodology["disclaimer"].lower()
    assert data["highlights"]

    assert client.get("/api/analytics/impact").status_code == 401


# ---------------------------------------------------------------------------
# Inventory CRUD, validation, search, filter, sort
# ---------------------------------------------------------------------------


def test_inventory_crud_search_filter_sort_and_validation(client, login, add_recipient):
    headers = login_for_new(client, "business", "inventory@example.com")
    ngo_headers = login_for_new(client, "ngo", "inventory-ngo@example.com")
    other_business = login_for_new(client, "business", "other-business@example.com")

    # Invalid payloads get useful 422 messages.
    invalid_date = client.post("/api/batches", json=batch_payload(expiry_date=(date.today() - timedelta(days=5)).isoformat()), headers=headers)
    assert invalid_date.status_code == 422
    assert "expiry" in invalid_date.json()["detail"].lower()
    assert client.post("/api/batches", json=batch_payload(category="Unobtainium"), headers=headers).status_code == 422
    assert client.post("/api/batches", json=batch_payload(quantity_kg=-3), headers=headers).status_code == 422
    assert client.post("/api/batches", json=batch_payload(latitude=12.9, longitude=None), headers=headers).status_code == 422

    today = date.today()
    tomatoes = client.post("/api/batches", json=batch_payload(), headers=headers)
    assert tomatoes.status_code == 201, tomatoes.text
    tomato = tomatoes.json()
    assert tomato["batch_code"].startswith("SL-")
    assert tomato["status"] == "Available"
    assert tomato["risk"]["score"] == 44.0 and tomato["risk"]["level"] == "Medium"
    assert tomato["latest_recommendation"] is None
    assert tomato["can_manage"] is True

    bananas_payload = batch_payload(
        food_name="Ripe Bananas", category="Produce", storage_type="Ambient", storage_temp_c=18,
        expiry_date=(today + timedelta(days=1)).isoformat(), supplier="Fruit Market",
    )
    bananas = client.post("/api/batches", json=bananas_payload, headers=headers).json()
    assert bananas["risk"]["level"] == "High"
    rice_payload = batch_payload(
        food_name="Basmati Rice", category="Pantry", storage_type="Ambient", storage_temp_c=21, condition="Excellent",
        expiry_date=(today + timedelta(days=120)).isoformat(), supplier="Wholesale Depot",
    )
    rice = client.post("/api/batches", json=rice_payload, headers=headers).json()
    assert rice["risk"]["level"] == "Low"

    search = client.get("/api/batches", params={"search": "tomato"}, headers=headers).json()
    assert search["total"] == 1 and search["items"][0]["food_name"] == "Fresh Tomatoes"
    by_category = client.get("/api/batches", params={"category": "Produce"}, headers=headers).json()
    assert by_category["total"] == 2
    by_risk = client.get("/api/batches", params={"risk_level": "High"}, headers=headers).json()
    assert [b["food_name"] for b in by_risk["items"]] == ["Ripe Bananas"]
    by_expiry = client.get("/api/batches", params={"sort": "expiry_asc", "category": "Produce"}, headers=headers).json()
    assert [b["food_name"] for b in by_expiry["items"]] == ["Ripe Bananas", "Fresh Tomatoes"]
    by_risk_sort = client.get("/api/batches", params={"sort": "risk_desc", "category": "Produce"}, headers=headers).json()
    assert [b["food_name"] for b in by_risk_sort["items"]] == ["Ripe Bananas", "Fresh Tomatoes"]

    detail = client.get(f"/api/batches/{tomato['id']}", headers=headers)
    assert detail.status_code == 200
    assert detail.json()["supplier"] == "Local Farm Collective"

    updated = client.put(f"/api/batches/{tomato['id']}", json={"quantity_kg": 50, "condition": "Excellent"}, headers=headers)
    assert updated.status_code == 200
    assert updated.json()["quantity_kg"] == 50 and updated.json()["condition"] == "Excellent"
    assert client.put(f"/api/batches/{tomato['id']}", json={"expiry_date": (today - timedelta(days=9)).isoformat()}, headers=headers).status_code == 422
    assert client.put(f"/api/batches/{tomato['id']}", json={}, headers=headers).status_code == 400

    # Authorization: NGOs can read but not change. Other businesses cannot change someone else's batch.
    assert client.get("/api/batches", headers=ngo_headers).status_code == 200
    assert client.put(f"/api/batches/{tomato['id']}", json={"quantity_kg": 10}, headers=ngo_headers).status_code == 403
    assert client.delete(f"/api/batches/{tomato['id']}", headers=ngo_headers).status_code == 403
    assert client.delete(f"/api/batches/{tomato['id']}", headers=other_business).status_code == 403
    assert client.get(f"/api/batches/{tomato['id']}", headers=other_business).json()["can_manage"] is False

    # A recommendation without approval history does not block deletion.
    rec = client.post(f"/api/circular/recommend/{rice['id']}", headers=headers)
    assert rec.status_code == 201
    assert client.put(f"/api/batches/{rice['id']}", json={"quantity_kg": 90}, headers=headers).status_code == 200
    assert client.delete(f"/api/batches/{rice['id']}", headers=headers).status_code == 200
    assert client.get(f"/api/batches/{rice['id']}", headers=headers).status_code == 404
    assert client.get("/api/batches/999999", headers=headers).status_code == 404


# ---------------------------------------------------------------------------
# Recipient directory and safety-aware matching API
# ---------------------------------------------------------------------------


def test_recipients_directory_and_safety_aware_matching(client, login, add_recipient):
    business = login_for_new(client, "business", "matcher@example.com")
    add_recipient(name="Cold Food Bank", accepted_categories=["Produce", "Bakery"], accepted_pathways=["DONATION"], has_cold_storage=True, current_load_kg=50, max_capacity_kg=500)
    add_recipient(name="Warm Kitchen", org_type="Community Kitchen", accepted_categories=["Produce"], accepted_pathways=["DONATION"], has_cold_storage=False, current_load_kg=50, max_capacity_kg=500)
    add_recipient(name="Compost Works", org_type="Composting Facility", address="HSR Layout", latitude=12.9121, longitude=77.6446, accepted_categories=["Produce"], accepted_pathways=["COMPOST"], has_cold_storage=False, current_load_kg=20, max_capacity_kg=500)
    add_recipient(name="Biogas Works", org_type="Biogas Facility", accepted_categories=["Produce"], accepted_pathways=["BIOGAS"], has_cold_storage=False, current_load_kg=20, max_capacity_kg=500)
    add_recipient(name="Paused Pantry", accepted_categories=["Produce"], accepted_pathways=["DONATION"], has_cold_storage=True, operating_status="Suspended")

    directory = client.get("/api/recipients", headers=business)
    assert directory.status_code == 200
    assert directory.json()["total"] == 5
    compost_only = client.get("/api/recipients", params={"pathway": "COMPOST"}, headers=business).json()
    assert [r["name"] for r in compost_only["items"]] == ["Compost Works"]
    by_category = client.get("/api/recipients", params={"category": "Meat & Seafood"}, headers=business).json()
    assert by_category["total"] == 0

    # Fresh, chilled tomatoes -> donation. Only cold-capable active recipients are returned.
    fresh = client.post("/api/batches", json=batch_payload(), headers=business).json()
    matching = client.post(f"/api/matching/recommend/{fresh['id']}", json={}, headers=business)
    assert matching.status_code == 200
    result = matching.json()
    assert result["evaluated_pathway"] == "DONATION" and result["blocked"] is False
    names = [m["name"] for m in result["matches"]]
    assert names == ["Cold Food Bank"]
    assert "Warm Kitchen" not in names and "Paused Pantry" not in names
    assert all(m["match_score"] >= 90 for m in result["matches"])
    assert {"match_score", "distance_km", "factors", "reasons", "accepted_categories", "available_capacity_kg"} <= set(result["matches"][0])

    # The engine allows Compost as an alternative for fresh produce.
    compost_alt = client.post(f"/api/matching/recommend/{fresh['id']}", json={"pathway": "COMPOST"}, headers=business).json()
    assert compost_alt["evaluated_pathway"] == "COMPOST" and compost_alt["blocked"] is False
    assert [m["name"] for m in compost_alt["matches"]] == ["Compost Works"]
    # Animal feed is not permitted for produce and matching cannot override that.
    animal_alt = client.post(f"/api/matching/recommend/{fresh['id']}", json={"pathway": "ANIMAL_FEED"}, headers=business).json()
    assert animal_alt["blocked"] is True and animal_alt["matches"] == []
    assert "does not permit" in animal_alt["message"]

    # Expired produce: donation is blocked for matching and only compost facilities are returned.
    expired = client.post(
        "/api/batches",
        json=batch_payload(food_name="Expired Tomatoes", received_date=(date.today() - timedelta(days=4)).isoformat(), expiry_date=(date.today() - timedelta(days=1)).isoformat()),
        headers=business,
    ).json()
    assert expired["risk"]["score"] == 100.0 and expired["risk"]["level"] == "Critical"
    default_match = client.post(f"/api/matching/recommend/{expired['id']}", json={}, headers=business).json()
    assert default_match["evaluated_pathway"] == "COMPOST"
    assert [m["name"] for m in default_match["matches"]] == ["Compost Works"]
    blocked_donation = client.post(f"/api/matching/recommend/{expired['id']}", json={"pathway": "DONATION"}, headers=business)
    assert blocked_donation.status_code == 200
    blocked_body = blocked_donation.json()
    assert blocked_body["blocked"] is True
    assert blocked_body["matches"] == []
    assert "blocked" in blocked_body["message"].lower()
    assert "expired" in blocked_body["message"].lower()

    # Fair condition -> Human Review. Default matching has no recipients; an approved alternative can still be explored.
    fair = client.post(
        "/api/batches",
        json=batch_payload(food_name="Fair Spinach", condition="Fair", storage_temp_c=5, expiry_date=(date.today() + timedelta(days=1)).isoformat()),
        headers=business,
    ).json()
    review = client.post(f"/api/matching/recommend/{fair['id']}", json={}, headers=business).json()
    assert review["evaluated_pathway"] == "HUMAN_REVIEW"
    assert review["matches"] == [] and review["blocked"] is False
    assert "human review" in review["message"].lower()
    review_compost = client.post(f"/api/matching/recommend/{fair['id']}", json={"pathway": "COMPOST"}, headers=business).json()
    assert review_compost["evaluated_pathway"] == "COMPOST"
    assert [m["name"] for m in review_compost["matches"]] == ["Compost Works"]

    # Recovered batches cannot be matched again.
    assert client.post("/api/matching/recommend/99999", json={}, headers=business).status_code == 404


# ---------------------------------------------------------------------------
# The exact judge demonstration: 8 steps
# ---------------------------------------------------------------------------


def test_judge_demo_scenario_end_to_end(seeded_client, login):
    client = seeded_client
    business = demo_headers(client, login, "business")
    admin = demo_headers(client, login, "admin")

    # STEP 1: live dashboard
    before_dashboard = client.get("/api/dashboard/summary", headers=business).json()
    before_impact = client.get("/api/analytics/impact", headers=admin).json()
    assert before_dashboard["metrics"]["total_batches"] == 33

    # STEP 2: add surplus batch
    added = client.post("/api/batches", json=batch_payload(), headers=business)
    assert added.status_code == 201, added.text
    batch = added.json()
    batch_id = batch["id"]
    assert batch["food_name"] == "Fresh Tomatoes" and batch["quantity_kg"] == 45.0
    assert batch["risk"]["score"] == 44.0
    assert batch["latest_recommendation"] is None

    # STEP 3: expiry risk engine
    risk = client.post(f"/api/risk/evaluate/{batch_id}", headers=business)
    assert risk.status_code == 200
    risk_data = risk.json()
    assert risk_data["score"] == 44.0 and risk_data["level"] == "Medium"
    assert risk_data["remaining_days"] == 2
    assert len(risk_data["factors"]) == 5
    assert any(f["key"] == "expiry_proximity" and f["points"] == 34.0 for f in risk_data["factors"])
    assert risk_data["immediate_action"]

    # STEP 4: Circular AI decision engine
    circular = client.post(f"/api/circular/recommend/{batch_id}", headers=business)
    assert circular.status_code == 201, circular.text
    decision = circular.json()
    assert decision["recommended_pathway"] == "DONATION"
    assert decision["eligibility_status"] == "Eligible"
    assert decision["donation_eligible"] is True
    assert decision["human_approval_required"] is True
    assert "subject to administrator approval" in decision["reason"]
    assert {alt["pathway"] for alt in decision["alternatives"]} >= {"COMPOST", "BIOGAS"}
    assert decision["id"] is not None and decision["stored"] is True
    assert client.get(f"/api/batches/{batch_id}", headers=business).json()["latest_recommendation"]["recommended_pathway"] == "DONATION"

    # STEP 5: matching recipients
    matched = client.post(f"/api/matching/recommend/{batch_id}", json={}, headers=business)
    assert matched.status_code == 200
    matching = matched.json()
    assert matching["evaluated_pathway"] == "DONATION" and matching["blocked"] is False
    assert len(matching["matches"]) >= 1
    assert matching["matches"][0]["name"] == "Hope Food Bank"
    scores = [m["match_score"] for m in matching["matches"]]
    assert scores == sorted(scores, reverse=True)
    recipient = matching["matches"][0]

    # STEP 6: send for human approval. Nothing is auto-approved.
    submitted = client.post(
        "/api/approvals",
        json={"batch_id": batch_id, "recipient_id": recipient["id"], "pathway": "DONATION", "notes": "Judge demo: 45 kg fresh tomatoes, pickup today at 4 PM."},
        headers=business,
    )
    assert submitted.status_code == 201, submitted.text
    request = submitted.json()
    approval_id = request["id"]
    assert request["status"] == "Pending"
    assert request["recipient"]["name"] == "Hope Food Bank"
    assert request["recommendation"]["recommended_pathway"] == "DONATION"
    # No impact yet, batch still available, duplicate blocked.
    mid_impact = client.get("/api/analytics/impact", headers=admin).json()
    assert mid_impact["totals"] == before_impact["totals"]
    assert client.get(f"/api/batches/{batch_id}", headers=business).json()["status"] == "Available"
    duplicate = client.post("/api/approvals", json={"batch_id": batch_id, "recipient_id": recipient["id"]}, headers=business)
    assert duplicate.status_code == 409
    # The requester cannot approve their own request.
    assert client.post(f"/api/approvals/{approval_id}/approve", headers=business).status_code == 403

    # Pending edits are blocked while the request is open.
    assert client.put(f"/api/batches/{batch_id}", json={"quantity_kg": 10}, headers=business).status_code == 409

    # STEP 7: administrator approves
    queue = client.get("/api/approvals", params={"status": "pending"}, headers=admin)
    assert queue.status_code == 200
    queue_data = queue.json()
    assert queue_data["viewer_can_decide"] is True
    assert any(item["id"] == approval_id for item in queue_data["items"])
    assert queue_data["counts"]["awaiting_decision"] >= 1

    approved = client.post(f"/api/approvals/{approval_id}/approve", json={"notes": "Checked cold chain and recipient capacity. Approved."}, headers=admin)
    assert approved.status_code == 200, approved.text
    decision_data = approved.json()
    assert decision_data["status"] == "Approved"
    assert decision_data["reviewer"]["role"] == "admin"
    assert decision_data["review_only"] is False
    assert decision_data["transaction"]["pathway"] == "DONATION"
    assert decision_data["transaction"]["quantity_kg"] == 45.0
    assert decision_data["transaction"]["co2_avoided_kg"] == 112.5  # 45 kg * 2.5
    assert decision_data["transaction"]["status"] == "Completed"
    assert client.post(f"/api/approvals/{approval_id}/approve", headers=admin).status_code == 409

    recovered_batch = client.get(f"/api/batches/{batch_id}", headers=business).json()
    assert recovered_batch["status"] == "Recovered"
    assert client.put(f"/api/batches/{batch_id}", json={"quantity_kg": 12}, headers=business).status_code == 409
    assert client.delete(f"/api/batches/{batch_id}", headers=business).status_code == 409

    # Audit record for the approval exists.
    audit = client.get("/api/approvals/audit", headers=admin).json()["items"]
    approval_audits = [a for a in audit if a["action"] == "APPROVAL_APPROVED" and a["entity_id"] == approval_id]
    assert len(approval_audits) == 1
    assert approval_audits[0]["details"]["batch_id"] == batch_id
    assert approval_audits[0]["user_id"] is not None

    # STEP 8: impact analytics updated from backend data
    after_impact = client.get("/api/analytics/impact", headers=admin).json()
    assert after_impact["totals"]["total_diverted_kg"] == before_impact["totals"]["total_diverted_kg"] + 45.0
    assert after_impact["totals"]["donation_kg"] == before_impact["totals"]["donation_kg"] + 45.0
    assert after_impact["totals"]["food_saved_kg"] == before_impact["totals"]["food_saved_kg"] + 45.0
    assert after_impact["totals"]["co2_avoided_kg"] == before_impact["totals"]["co2_avoided_kg"] + 112.5
    assert after_impact["totals"]["recovery_events"] == before_impact["totals"]["recovery_events"] + 1

    after_dashboard = client.get("/api/dashboard/summary", headers=business).json()
    assert after_dashboard["metrics"]["total_batches"] == before_dashboard["metrics"]["total_batches"] + 1
    assert after_dashboard["metrics"]["food_saved_kg"] == before_dashboard["metrics"]["food_saved_kg"] + 45.0
    assert after_dashboard["metrics"]["food_waste_prevented_kg"] == before_dashboard["metrics"]["food_waste_prevented_kg"] + 45.0
    assert after_dashboard["metrics"]["co2_avoided_kg"] == before_dashboard["metrics"]["co2_avoided_kg"] + 112.5
    # Pending donation created then approved: count returns to its starting value.
    assert after_dashboard["metrics"]["pending_donations"] == before_dashboard["metrics"]["pending_donations"]


# ---------------------------------------------------------------------------
# Failure demonstration: expired food, human review, no auto approval
# ---------------------------------------------------------------------------


def test_failure_demo_expired_food_is_blocked_and_human_review_is_required(seeded_client, login):
    client = seeded_client
    business = demo_headers(client, login, "business")
    admin = demo_headers(client, login, "admin")
    before_impact = client.get("/api/analytics/impact", headers=admin).json()

    today = date.today()
    expired_payload = batch_payload(
        food_name="Expired Salad Tomatoes",
        received_date=(today - timedelta(days=4)).isoformat(),
        expiry_date=(today - timedelta(days=1)).isoformat(),
    )
    expired = client.post("/api/batches", json=expired_payload, headers=business)
    assert expired.status_code == 201
    expired_batch = expired.json()
    batch_id = expired_batch["id"]
    assert expired_batch["risk"]["score"] == 100.0 and expired_batch["risk"]["level"] == "Critical"

    # Risk + Circular engine
    risk = client.post(f"/api/risk/evaluate/{batch_id}", headers=business).json()
    assert risk["expired"] is True and risk["remaining_days"] == -1
    decision = client.post(f"/api/circular/recommend/{batch_id}", headers=business).json()
    assert decision["recommended_pathway"] == "COMPOST"
    assert decision["donation_eligible"] is False
    assert decision["eligibility_status"] == "Blocked"
    assert any("expired" in reason.lower() for reason in decision["blocked_reasons"])
    assert "expired" in decision["reason"].lower() and "blocked" in decision["reason"].lower()
    assert all(alt["pathway"] != "DONATION" for alt in decision["alternatives"])
    checks = {c["name"]: c["state"] for c in decision["donation_checks"]}
    assert checks["Expiry gate"] == "fail"
    assert decision["human_approval_required"] is True

    # Matching cannot override the block.
    blocked = client.post(f"/api/matching/recommend/{batch_id}", json={"pathway": "DONATION"}, headers=business).json()
    assert blocked["blocked"] is True and blocked["matches"] == []
    assert "blocked" in blocked["message"].lower() and "expired" in blocked["message"].lower()

    default_match = client.post(f"/api/matching/recommend/{batch_id}", json={}, headers=business).json()
    assert default_match["evaluated_pathway"] == "COMPOST" and default_match["blocked"] is False
    assert len(default_match["matches"]) >= 1
    assert all("COMPOST" in m["accepted_pathways"] for m in default_match["matches"])
    assert all("Food Bank" != m["org_type"] and m["org_type"] != "Community Kitchen" for m in default_match["matches"])
    compost_recipient = default_match["matches"][0]

    # Direct donation request is rejected by the API.
    for bad_body in (
        {"batch_id": batch_id, "pathway": "DONATION", "recipient_id": compost_recipient["id"]},
        {"batch_id": batch_id, "pathway": "DONATION"},
    ):
        denied = client.post("/api/approvals", json=bad_body, headers=business)
        assert denied.status_code == 409
        assert "donation" in denied.json()["detail"].lower()

    # Alternative recovery route works, but still needs admin approval.
    submitted = client.post(
        "/api/approvals",
        json={"batch_id": batch_id, "pathway": "COMPOST", "recipient_id": compost_recipient["id"], "notes": "Expired produce for composting."},
        headers=business,
    )
    assert submitted.status_code == 201, submitted.text
    request = submitted.json()
    assert request["pathway"] == "COMPOST" and request["status"] == "Pending"
    assert client.post(f"/api/approvals/{request['id']}/approve", headers=business).status_code == 403
    approved = client.post(f"/api/approvals/{request['id']}/approve", json={"notes": "Donation blocked. Compost route approved."}, headers=admin)
    assert approved.status_code == 200, approved.text
    body = approved.json()
    assert body["status"] == "Approved" and body["review_only"] is False
    assert body["transaction"]["pathway"] == "COMPOST"
    assert body["transaction"]["co2_avoided_kg"] == 22.5  # 45 kg * 0.5
    after_compost = client.get("/api/analytics/impact", headers=admin).json()
    assert after_compost["totals"]["compost_kg"] == before_impact["totals"]["compost_kg"] + 45.0
    assert after_compost["totals"]["co2_avoided_kg"] == before_impact["totals"]["co2_avoided_kg"] + 22.5
    assert after_compost["totals"]["donation_kg"] == before_impact["totals"]["donation_kg"]

    # Uncertain case: Fair condition -> Human Review. Donation is not offered.
    uncertain_payload = batch_payload(
        food_name="Uncertain Spinach",
        condition="Fair",
        storage_temp_c=5,
        expiry_date=(today + timedelta(days=2)).isoformat(),
    )
    uncertain = client.post("/api/batches", json=uncertain_payload, headers=business).json()
    uncertain_id = uncertain["id"]
    assert uncertain["risk"]["score"] == 54.0
    review = client.post(f"/api/circular/recommend/{uncertain_id}", headers=business).json()
    assert review["recommended_pathway"] == "HUMAN_REVIEW"
    assert review["eligibility_status"] == "Conditional"
    assert review["donation_eligible"] is False
    assert any("inspect" in r.lower() for r in review["review_reasons"])
    assert {alt["pathway"] for alt in review["alternatives"]} == {"COMPOST", "BIOGAS"}
    denied = client.post("/api/approvals", json={"batch_id": uncertain_id, "pathway": "DONATION"}, headers=business)
    assert denied.status_code == 409
    review_match = client.post(f"/api/matching/recommend/{uncertain_id}", json={}, headers=business).json()
    assert review_match["evaluated_pathway"] == "HUMAN_REVIEW" and review_match["matches"] == []
    assert "human review" in review_match["message"].lower()

    escalation = client.post("/api/approvals", json={"batch_id": uncertain_id, "notes": "Please inspect condition before deciding."}, headers=business)
    assert escalation.status_code == 201
    escalation_data = escalation.json()
    assert escalation_data["pathway"] == "HUMAN_REVIEW" and escalation_data["status"] == "Pending"
    impact_before_review = client.get("/api/analytics/impact", headers=admin).json()
    closed = client.post(f"/api/approvals/{escalation_data['id']}/approve", json={"notes": "Review closed; batch remains on hold."}, headers=admin)
    assert closed.status_code == 200
    closed_body = closed.json()
    assert closed_body["review_only"] is True and closed_body["transaction"] is None
    assert client.get(f"/api/batches/{uncertain_id}", headers=business).json()["status"] == "Available"
    assert client.get("/api/analytics/impact", headers=admin).json()["totals"] == impact_before_review["totals"]


# ---------------------------------------------------------------------------
# Reject / inspection / audit workflow
# ---------------------------------------------------------------------------


def test_reject_inspect_permissions_and_notifications(seeded_client, login):
    client = seeded_client
    admin = demo_headers(client, login, "admin")
    business = demo_headers(client, login, "business")

    queue = client.get("/api/approvals", headers=admin).json()
    assert queue["viewer_can_decide"] is True
    pending = queue["items"]
    yogurt = next(item for item in pending if item["batch"]["food_name"] == "Greek Yogurt")
    juice = next(item for item in pending if item["batch"]["food_name"] == "Orange Juice")
    croissants = next(item for item in pending if item["batch"]["food_name"] == "Butter Croissants")
    assert yogurt["status"] == "Pending" and yogurt["recipient"]["name"] == "Hope Food Bank"
    assert croissants["status"] == "Inspection Requested"

    before_impact = client.get("/api/analytics/impact", headers=admin).json()

    # Reject requires a reason; a non-admin gets 403.
    assert client.post(f"/api/approvals/{yogurt['id']}/reject", json={"notes": ""}, headers=admin).status_code == 422
    assert client.post(f"/api/approvals/{yogurt['id']}/reject", json={"notes": "Seal damaged."}, headers=business).status_code == 403
    rejected = client.post(f"/api/approvals/{yogurt['id']}/reject", json={"notes": "Seal damage found at pickup inspection."}, headers=admin)
    assert rejected.status_code == 200, rejected.text
    rejected_body = rejected.json()
    assert rejected_body["status"] == "Rejected"
    assert "Seal damage" in rejected_body["decision_notes"]
    assert client.get("/api/analytics/impact", headers=admin).json()["totals"] == before_impact["totals"]
    assert client.post(f"/api/approvals/{yogurt['id']}/approve", headers=admin).status_code == 409

    # Inspection request -> then approve.
    assert client.post(f"/api/approvals/{juice['id']}/inspect", json={"notes": "x"}, headers=admin).status_code == 422
    inspected = client.post(f"/api/approvals/{juice['id']}/inspect", json={"notes": "Check the carton seals and record batch temperature."}, headers=admin)
    assert inspected.status_code == 200
    inspected_body = inspected.json()
    assert inspected_body["status"] == "Inspection Requested"
    assert inspected_body["reviewed_by"] is None or inspected_body["is_pending"] is True
    assert client.post(f"/api/approvals/{juice['id']}/inspect", json={"notes": "Again please."}, headers=admin).status_code == 409
    approved = client.post(f"/api/approvals/{juice['id']}/approve", json={"notes": "Seals intact. Approved."}, headers=admin)
    assert approved.status_code == 200, approved.text
    approved_body = approved.json()
    assert approved_body["status"] == "Approved"
    assert approved_body["transaction"]["pathway"] == "DONATION"
    assert approved_body["transaction"]["quantity_kg"] == 36.0
    assert approved_body["transaction"]["co2_avoided_kg"] == 90.0
    after_impact = client.get("/api/analytics/impact", headers=admin).json()
    assert after_impact["totals"]["donation_kg"] == before_impact["totals"]["donation_kg"] + 36.0
    assert after_impact["totals"]["co2_avoided_kg"] == before_impact["totals"]["co2_avoided_kg"] + 90.0

    # History filter and counts.
    history = client.get("/api/approvals", params={"status": "history"}, headers=admin).json()
    assert all(not item["is_pending"] for item in history["items"])
    all_list = client.get("/api/approvals", params={"status": "all"}, headers=admin).json()
    assert all_list["total"] == all_list["counts"]["all"]
    assert all_list["counts"]["pending"] + all_list["counts"]["inspection_requested"] + all_list["counts"]["approved"] + all_list["counts"]["rejected"] == all_list["counts"]["all"]
    assert client.get(f"/api/approvals/{juice['id']}", headers=business).json()["status"] == "Approved"
    assert client.get("/api/approvals/999999", headers=admin).status_code == 404

    # Audit records for each decision.
    audit = client.get("/api/approvals/audit", headers=admin).json()["items"]
    actions_for_yogurt = {a["action"] for a in audit if a["entity_type"] == "approval_request" and a["entity_id"] == yogurt["id"]}
    actions_for_juice = {a["action"] for a in audit if a["entity_type"] == "approval_request" and a["entity_id"] == juice["id"]}
    assert {"APPROVAL_REQUESTED", "APPROVAL_REJECTED"} <= actions_for_yogurt
    assert {"APPROVAL_REQUESTED", "INSPECTION_REQUESTED", "APPROVAL_APPROVED"} <= actions_for_juice

    # Notification centre: unread counts, read one, read all, visibility.
    notifications = client.get("/api/notifications", headers=admin).json()
    assert notifications["unread_count"] > 0
    first = notifications["items"][0]
    read_one = client.post(f"/api/notifications/{first['id']}/read", headers=admin)
    assert read_one.status_code == 200 and read_one.json()["is_read"] is True
    read_all = client.post("/api/notifications/read-all", headers=admin)
    assert read_all.status_code == 200 and read_all.json()["updated"] >= 1
    after_read = client.get("/api/notifications", headers=admin).json()
    assert after_read["unread_count"] == 0
    assert client.get("/api/notifications", params={"unread_only": True}, headers=admin).json()["items"] == []
    assert client.post("/api/notifications/999999/read", headers=admin).status_code == 404

    # An NGO does not see admin-only approval alerts.
    ngo = demo_headers(client, login, "ngo")
    ngo_notifications = client.get("/api/notifications", headers=ngo).json()
    assert all(item["audience_role"] != "admin" for item in ngo_notifications["items"])
    assert client.get("/api/notifications").status_code == 401


def test_configurable_impact_factor_is_applied_and_labelled(seeded_client, login, monkeypatch):
    client = seeded_client
    business = demo_headers(client, login, "business")
    admin = demo_headers(client, login, "admin")
    monkeypatch.setenv("IMPACT_FACTOR_DONATION", "3.0")

    impact_before = client.get("/api/analytics/impact", headers=admin).json()
    donation_factor = next(f for f in impact_before["methodology"]["factors"] if f["pathway"] == "DONATION")
    assert donation_factor["kg_co2e_per_kg"] == 3.0
    assert donation_factor["is_estimate"] is True

    batch = client.post("/api/batches", json=batch_payload(food_name="Factor Test Apples", quantity_kg=20), headers=business).json()
    client.post(f"/api/circular/recommend/{batch['id']}", headers=business)
    matches = client.post(f"/api/matching/recommend/{batch['id']}", json={}, headers=business).json()["matches"]
    assert matches
    submitted = client.post("/api/approvals", json={"batch_id": batch["id"], "recipient_id": matches[0]["id"]}, headers=business).json()
    approved = client.post(f"/api/approvals/{submitted['id']}/approve", headers=admin)
    assert approved.status_code == 200, approved.text
    assert approved.json()["transaction"]["co2_avoided_kg"] == 60.0  # 20 kg * 3.0
    impact_after = client.get("/api/analytics/impact", headers=admin).json()
    assert impact_after["totals"]["co2_avoided_kg"] == impact_before["totals"]["co2_avoided_kg"] + 60.0
