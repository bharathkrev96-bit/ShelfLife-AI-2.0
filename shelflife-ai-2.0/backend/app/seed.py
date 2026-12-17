"""Seed the database with realistic, internally consistent demonstration data.

Run from the backend folder:
    python -m app.seed            # seed only if the database is empty
    python -m app.seed --reset    # drop all tables, then seed a fresh demo
"""
from __future__ import annotations

import argparse
from datetime import date, datetime, time, timedelta
from typing import Any

from sqlalchemy.orm import Session

from .database import SessionLocal, engine, init_db
from .models import (
    ApprovalRequest,
    AuditLog,
    FoodBatch,
    Notification,
    Recipient,
    RecoveryRecommendation,
    RecoveryTransaction,
    User,
    utcnow,
)
from .services.circular_engine import evaluate_circular
from .services.expiry_engine import evaluate_risk
from .services.presenters import notify
from .services.rules import PATHWAY_META, ROLE_LABELS, impact_for_kg
from .utils.security import hash_password

DEMO_ACCOUNTS = [
    {
        "email": "admin@shelflife.ai",
        "password": "Admin@123",
        "full_name": "Ananya Rao",
        "organization_name": "ShelfLife AI Network",
        "role": "admin",
        "days_ago": 45,
    },
    {
        "email": "business@shelflife.ai",
        "password": "Demo@123",
        "full_name": "Arjun Mehta",
        "organization_name": "Green Fork Kitchen",
        "role": "business",
        "days_ago": 38,
    },
    {
        "email": "retail@shelflife.ai",
        "password": "Demo@123",
        "full_name": "Meera Nair",
        "organization_name": "FreshMart Retail",
        "role": "retailer",
        "days_ago": 32,
    },
    {
        "email": "ngo@shelflife.ai",
        "password": "Demo@123",
        "full_name": "Kabir Sen",
        "organization_name": "Hope Food Bank",
        "role": "ngo",
        "days_ago": 28,
    },
]

LOCATIONS: dict[str, tuple[str, float, float]] = {
    "Indiranagar": ("Indiranagar, Bengaluru 560038", 12.9719, 77.6412),
    "Koramangala": ("Koramangala, Bengaluru 560034", 12.9352, 77.6245),
    "Jayanagar": ("Jayanagar, Bengaluru 560041", 12.9299, 77.5821),
    "MG Road": ("MG Road, Bengaluru 560001", 12.9756, 77.6068),
    "Whitefield": ("Whitefield, Bengaluru 560066", 12.9698, 77.7500),
    "Hebbal": ("Hebbal, Bengaluru 560024", 13.0358, 77.5970),
    "Yeshwanthpur": ("Yeshwanthpur, Bengaluru 560022", 13.0280, 77.5540),
    "Electronic City": ("Electronic City, Bengaluru 560100", 12.8452, 77.6602),
    "Malleshwaram": ("Malleshwaram, Bengaluru 560003", 13.0031, 77.5643),
    "HSR Layout": ("HSR Layout, Bengaluru 560102", 12.9121, 77.6446),
    "Yelahanka": ("Yelahanka, Bengaluru 560064", 13.1007, 77.5963),
    "Rajajinagar": ("Rajajinagar, Bengaluru 560010", 12.9916, 77.5525),
    "Bellandur": ("Bellandur, Bengaluru 560103", 12.9250, 77.6784),
}

ALL_CATEGORIES = ["Produce", "Bakery", "Dairy", "Meat & Seafood", "Prepared Meals", "Pantry", "Frozen Foods", "Beverages"]

RECIPIENTS: list[dict[str, Any]] = [
    {
        "name": "Hope Food Bank",
        "org_type": "Food Bank",
        "contact_email": "intake@hopefoodbank.org",
        "phone": "+91 80 4123 1101",
        "area": "Koramangala",
        "accepted_categories": ALL_CATEGORIES,
        "accepted_pathways": ["DONATION"],
        "required_quantity_kg": 50,
        "max_capacity_kg": 1200,
        "current_load_kg": 740,
        "has_cold_storage": True,
        "operating_status": "Active",
        "operating_hours": "07:00 - 21:00",
    },
    {
        "name": "Annamrita Foundation",
        "org_type": "NGO",
        "contact_email": "kitchen@annamrita.org",
        "phone": "+91 80 4123 1102",
        "area": "Malleshwaram",
        "accepted_categories": ["Produce", "Bakery", "Dairy", "Prepared Meals", "Pantry", "Beverages"],
        "accepted_pathways": ["DONATION"],
        "required_quantity_kg": 40,
        "max_capacity_kg": 900,
        "current_load_kg": 560,
        "has_cold_storage": True,
        "operating_status": "Active",
        "operating_hours": "08:00 - 20:00",
    },
    {
        "name": "Akshaya Patra Community Kitchen",
        "org_type": "Community Kitchen",
        "contact_email": "surplus@akshayapatra.org",
        "phone": "+91 80 4123 1103",
        "area": "Rajajinagar",
        "accepted_categories": ALL_CATEGORIES,
        "accepted_pathways": ["DONATION"],
        "required_quantity_kg": 30,
        "max_capacity_kg": 800,
        "current_load_kg": 455,
        "has_cold_storage": True,
        "operating_status": "Active",
        "operating_hours": "06:30 - 19:30",
    },
    {
        "name": "No Hungry Child Foundation",
        "org_type": "NGO",
        "contact_email": "relief@nohungrychild.org",
        "phone": "+91 80 4123 1104",
        "area": "Yeshwanthpur",
        "accepted_categories": ALL_CATEGORIES,
        "accepted_pathways": ["DONATION"],
        "required_quantity_kg": 25,
        "max_capacity_kg": 600,
        "current_load_kg": 180,
        "has_cold_storage": True,
        "operating_status": "Active",
        "operating_hours": "08:00 - 21:00",
    },
    {
        "name": "Shanti Nivas Shelter Kitchen",
        "org_type": "Community Kitchen",
        "contact_email": "meals@shantinivas.org",
        "phone": "+91 80 4123 1105",
        "area": "Jayanagar",
        "accepted_categories": ["Produce", "Bakery", "Dairy", "Prepared Meals", "Pantry", "Beverages"],
        "accepted_pathways": ["DONATION"],
        "required_quantity_kg": 15,
        "max_capacity_kg": 300,
        "current_load_kg": 80,
        "has_cold_storage": False,
        "operating_status": "Active",
        "operating_hours": "09:00 - 19:00",
    },
    {
        "name": "GreenCycle Compost",
        "org_type": "Composting Facility",
        "contact_email": "ops@greencycle.in",
        "phone": "+91 80 4123 2101",
        "area": "HSR Layout",
        "accepted_categories": ["Produce", "Bakery", "Dairy", "Prepared Meals", "Pantry"],
        "accepted_pathways": ["COMPOST"],
        "required_quantity_kg": 10,
        "max_capacity_kg": 500,
        "current_load_kg": 120,
        "has_cold_storage": False,
        "operating_status": "Active",
        "operating_hours": "07:00 - 18:00",
    },
    {
        "name": "Namma Soil Collective",
        "org_type": "Composting Facility",
        "contact_email": "hello@nammasoil.org",
        "phone": "+91 80 4123 2102",
        "area": "Yelahanka",
        "accepted_categories": ["Produce", "Bakery", "Pantry"],
        "accepted_pathways": ["COMPOST"],
        "required_quantity_kg": 20,
        "max_capacity_kg": 400,
        "current_load_kg": 280,
        "has_cold_storage": False,
        "operating_status": "Active",
        "operating_hours": "07:30 - 17:30",
    },
    {
        "name": "BioUrja Energy",
        "org_type": "Biogas Facility",
        "contact_email": "feedstock@biourja.in",
        "phone": "+91 80 4123 3101",
        "area": "Electronic City",
        "accepted_categories": ALL_CATEGORIES,
        "accepted_pathways": ["BIOGAS"],
        "required_quantity_kg": 50,
        "max_capacity_kg": 1000,
        "current_load_kg": 410,
        "has_cold_storage": False,
        "operating_status": "Active",
        "operating_hours": "06:00 - 22:00",
    },
    {
        "name": "Kaveri Biogas Plant",
        "org_type": "Biogas Facility",
        "contact_email": "plant@kaveribiogas.in",
        "phone": "+91 80 4123 3102",
        "area": "Hebbal",
        "accepted_categories": ["Produce", "Bakery", "Dairy", "Meat & Seafood", "Prepared Meals", "Frozen Foods", "Beverages"],
        "accepted_pathways": ["BIOGAS"],
        "required_quantity_kg": 40,
        "max_capacity_kg": 700,
        "current_load_kg": 300,
        "has_cold_storage": False,
        "operating_status": "Limited",
        "operating_hours": "07:00 - 19:00",
    },
    {
        "name": "AgriFeed Recovery",
        "org_type": "Recovery Facility",
        "contact_email": "intake@agrifeed.in",
        "phone": "+91 80 4123 4101",
        "area": "Whitefield",
        "accepted_categories": ["Bakery", "Pantry"],
        "accepted_pathways": ["ANIMAL_FEED"],
        "required_quantity_kg": 10,
        "max_capacity_kg": 450,
        "current_load_kg": 100,
        "has_cold_storage": False,
        "operating_status": "Active",
        "operating_hours": "08:00 - 18:00",
    },
    {
        "name": "Mavuno Animal Nutrition",
        "org_type": "Recovery Facility",
        "contact_email": "dispatch@mavuno.in",
        "phone": "+91 80 4123 4102",
        "area": "Bellandur",
        "accepted_categories": ["Bakery"],
        "accepted_pathways": ["ANIMAL_FEED"],
        "required_quantity_kg": 15,
        "max_capacity_kg": 350,
        "current_load_kg": 60,
        "has_cold_storage": False,
        "operating_status": "Active",
        "operating_hours": "08:00 - 17:00",
    },
    {
        "name": "City Harvest Rescue",
        "org_type": "Food Bank",
        "contact_email": "rescue@cityharvest.org",
        "phone": "+91 80 4123 1106",
        "area": "MG Road",
        "accepted_categories": ALL_CATEGORIES,
        "accepted_pathways": ["DONATION"],
        "required_quantity_kg": 30,
        "max_capacity_kg": 450,
        "current_load_kg": 340,
        "has_cold_storage": True,
        "operating_status": "Limited",
        "operating_hours": "09:00 - 18:00",
    },
]

# Each batch: name, category, kg, storage, temp, condition, received_days_ago, expiry_in_days,
# area, supplier. Completion / pending details are attached by name below.
BATCHES: list[dict[str, Any]] = [
    {"food_name": "Fresh Tomatoes", "category": "Produce", "quantity_kg": 45, "storage_type": "Refrigerated", "storage_temp_c": 4, "condition": "Good", "received_offset": -1, "expiry_offset": 2, "area": "Indiranagar", "supplier": "Local Farm Collective"},
    {"food_name": "Baby Spinach", "category": "Produce", "quantity_kg": 18, "storage_type": "Refrigerated", "storage_temp_c": 5, "condition": "Fair", "received_offset": -3, "expiry_offset": 1, "area": "Indiranagar", "supplier": "Green Valley Farms"},
    {"food_name": "Ripe Bananas", "category": "Produce", "quantity_kg": 30, "storage_type": "Ambient", "storage_temp_c": 18, "condition": "Good", "received_offset": -4, "expiry_offset": 1, "area": "Koramangala", "supplier": "Cauvery Fruit Traders"},
    {"food_name": "Sourdough Loaves", "category": "Bakery", "quantity_kg": 22, "storage_type": "Ambient", "storage_temp_c": 20, "condition": "Good", "received_offset": -6, "expiry_offset": -3, "area": "Indiranagar", "supplier": "Crust & Crumb Bakery"},
    {"food_name": "Butter Croissants", "category": "Bakery", "quantity_kg": 12, "storage_type": "Ambient", "storage_temp_c": 22, "condition": "Fair", "received_offset": -1, "expiry_offset": 1, "area": "Koramangala", "supplier": "Crust & Crumb Bakery"},
    {"food_name": "Whole Milk", "category": "Dairy", "quantity_kg": 60, "storage_type": "Refrigerated", "storage_temp_c": 3, "condition": "Good", "received_offset": -2, "expiry_offset": 4, "area": "Whitefield", "supplier": "Nandini Dairy Hub"},
    {"food_name": "Greek Yogurt", "category": "Dairy", "quantity_kg": 35, "storage_type": "Refrigerated", "storage_temp_c": 3, "condition": "Good", "received_offset": -5, "expiry_offset": 2, "area": "Indiranagar", "supplier": "Nandini Dairy Hub"},
    {"food_name": "Aged Cheddar", "category": "Dairy", "quantity_kg": 25, "storage_type": "Refrigerated", "storage_temp_c": 8, "condition": "Good", "received_offset": -2, "expiry_offset": 10, "area": "Jayanagar", "supplier": "Karnataka Cheese Co."},
    {"food_name": "Chicken Breast", "category": "Meat & Seafood", "quantity_kg": 40, "storage_type": "Refrigerated", "storage_temp_c": 2, "condition": "Good", "received_offset": -2, "expiry_offset": 1, "area": "Koramangala", "supplier": "Noor Meat Supply"},
    {"food_name": "Salmon Fillets", "category": "Meat & Seafood", "quantity_kg": 15, "storage_type": "Refrigerated", "storage_temp_c": 3, "condition": "Excellent", "received_offset": -3, "expiry_offset": 1, "area": "MG Road", "supplier": "Coastal Catch Seafood"},
    {"food_name": "Beef Mince", "category": "Meat & Seafood", "quantity_kg": 20, "storage_type": "Refrigerated", "storage_temp_c": 12, "condition": "Good", "received_offset": -1, "expiry_offset": 3, "area": "Whitefield", "supplier": "Noor Meat Supply"},
    {"food_name": "Vegetable Pasta", "category": "Prepared Meals", "quantity_kg": 28, "storage_type": "Refrigerated", "storage_temp_c": 3, "condition": "Excellent", "received_offset": -1, "expiry_offset": 2, "area": "Indiranagar", "supplier": "Green Fork Kitchen"},
    {"food_name": "Vegetable Curry", "category": "Prepared Meals", "quantity_kg": 20, "storage_type": "Refrigerated", "storage_temp_c": 5, "condition": "Good", "received_offset": -2, "expiry_offset": 0, "area": "Indiranagar", "supplier": "Green Fork Kitchen"},
    {"food_name": "Basmati Rice & Lentils", "category": "Pantry", "quantity_kg": 80, "storage_type": "Ambient", "storage_temp_c": 21, "condition": "Excellent", "received_offset": -12, "expiry_offset": 120, "area": "Yeshwanthpur", "supplier": "Annapurna Wholesale"},
    {"food_name": "Canned Chickpeas", "category": "Pantry", "quantity_kg": 55, "storage_type": "Ambient", "storage_temp_c": 21, "condition": "Good", "received_offset": -30, "expiry_offset": 200, "area": "Yeshwanthpur", "supplier": "Annapurna Wholesale"},
    {"food_name": "Cold-Pressed Olive Oil", "category": "Pantry", "quantity_kg": 24, "storage_type": "Ambient", "storage_temp_c": 20, "condition": "Excellent", "received_offset": -25, "expiry_offset": 90, "area": "Malleshwaram", "supplier": "Mediterra Imports"},
    {"food_name": "Orange Juice", "category": "Beverages", "quantity_kg": 36, "storage_type": "Refrigerated", "storage_temp_c": 5, "condition": "Good", "received_offset": -2, "expiry_offset": 5, "area": "Koramangala", "supplier": "Cauvery Fruit Traders"},
    {"food_name": "Sparkling Water", "category": "Beverages", "quantity_kg": 48, "storage_type": "Ambient", "storage_temp_c": 21, "condition": "Excellent", "received_offset": -3, "expiry_offset": 25, "area": "MG Road", "supplier": "Aqua Pure Distributors"},
    {"food_name": "Frozen Green Peas", "category": "Frozen Foods", "quantity_kg": 50, "storage_type": "Frozen", "storage_temp_c": -19, "condition": "Excellent", "received_offset": -20, "expiry_offset": 60, "area": "Hebbal", "supplier": "FrostLine Foods"},
    {"food_name": "Frozen Mixed Berries", "category": "Frozen Foods", "quantity_kg": 25, "storage_type": "Frozen", "storage_temp_c": -12, "condition": "Good", "received_offset": -15, "expiry_offset": 20, "area": "Hebbal", "supplier": "FrostLine Foods"},
    {"food_name": "Frozen Margherita Pizzas", "category": "Frozen Foods", "quantity_kg": 30, "storage_type": "Frozen", "storage_temp_c": -18, "condition": "Good", "received_offset": -5, "expiry_offset": 45, "area": "Whitefield", "supplier": "FrostLine Foods"},
    {"food_name": "Bagels", "category": "Bakery", "quantity_kg": 16, "storage_type": "Ambient", "storage_temp_c": 20, "condition": "Excellent", "received_offset": -3, "expiry_offset": 4, "area": "Indiranagar", "supplier": "Crust & Crumb Bakery"},
    {"food_name": "Mixed Salad Boxes", "category": "Produce", "quantity_kg": 14, "storage_type": "Refrigerated", "storage_temp_c": 6, "condition": "Poor", "received_offset": -4, "expiry_offset": 2, "area": "Koramangala", "supplier": "Green Valley Farms"},
    {"food_name": "Button Mushrooms", "category": "Produce", "quantity_kg": 10, "storage_type": "Refrigerated", "storage_temp_c": 7, "condition": "Spoiled", "received_offset": -5, "expiry_offset": 1, "area": "Indiranagar", "supplier": "Green Valley Farms"},
    {"food_name": "Ripe Mangoes", "category": "Produce", "quantity_kg": 40, "storage_type": "Ambient", "storage_temp_c": 23, "condition": "Good", "received_offset": -3, "expiry_offset": 3, "area": "Jayanagar", "supplier": "Cauvery Fruit Traders"},
    {"food_name": "Buttermilk", "category": "Dairy", "quantity_kg": 18, "storage_type": "Refrigerated", "storage_temp_c": 4, "condition": "Fair", "received_offset": -3, "expiry_offset": 3, "area": "Jayanagar", "supplier": "Nandini Dairy Hub"},
    {"food_name": "Frozen Burger Patties", "category": "Meat & Seafood", "quantity_kg": 22, "storage_type": "Frozen", "storage_temp_c": -18, "condition": "Good", "received_offset": -10, "expiry_offset": 25, "area": "Whitefield", "supplier": "Noor Meat Supply"},
    {"food_name": "Fruit Cups", "category": "Produce", "quantity_kg": 20, "storage_type": "Refrigerated", "storage_temp_c": 4, "condition": "Excellent", "received_offset": -12, "expiry_offset": 2, "area": "Indiranagar", "supplier": "Green Valley Farms"},
    {"food_name": "Assorted Breads", "category": "Bakery", "quantity_kg": 35, "storage_type": "Ambient", "storage_temp_c": 20, "condition": "Good", "received_offset": -13, "expiry_offset": -8, "area": "Indiranagar", "supplier": "Crust & Crumb Bakery"},
    {"food_name": "Bottled Fruit Smoothies", "category": "Beverages", "quantity_kg": 24, "storage_type": "Refrigerated", "storage_temp_c": 4, "condition": "Good", "received_offset": -10, "expiry_offset": 3, "area": "Koramangala", "supplier": "Cauvery Fruit Traders"},
    {"food_name": "Canned Peaches", "category": "Pantry", "quantity_kg": 45, "storage_type": "Ambient", "storage_temp_c": 21, "condition": "Excellent", "received_offset": -50, "expiry_offset": 180, "area": "Yeshwanthpur", "supplier": "Annapurna Wholesale"},
    {"food_name": "Frozen Vegetable Mix", "category": "Frozen Foods", "quantity_kg": 60, "storage_type": "Frozen", "storage_temp_c": -19, "condition": "Good", "received_offset": -30, "expiry_offset": 75, "area": "Hebbal", "supplier": "FrostLine Foods"},
    {"food_name": "Dry Penne Pasta", "category": "Pantry", "quantity_kg": 40, "storage_type": "Ambient", "storage_temp_c": 21, "condition": "Excellent", "received_offset": -60, "expiry_offset": 365, "area": "Yeshwanthpur", "supplier": "Annapurna Wholesale"},
]

# Completed recovery history. day anchors for approval timestamps are relative to today.
COMPLETED = {
    "Sourdough Loaves": {"recipient": "AgriFeed Recovery", "pathway": "ANIMAL_FEED", "days_ago": 2},
    "Whole Milk": {"recipient": "Hope Food Bank", "pathway": "DONATION", "days_ago": 2},
    "Basmati Rice & Lentils": {"recipient": "Annamrita Foundation", "pathway": "DONATION", "days_ago": 7},
    "Frozen Green Peas": {"recipient": "Akshaya Patra Community Kitchen", "pathway": "DONATION", "days_ago": 14},
    "Mixed Salad Boxes": {"recipient": "GreenCycle Compost", "pathway": "COMPOST", "days_ago": 1},
    "Button Mushrooms": {"recipient": "BioUrja Energy", "pathway": "BIOGAS", "days_ago": 0},
    "Fruit Cups": {"recipient": "No Hungry Child Foundation", "pathway": "DONATION", "days_ago": 9},
    "Assorted Breads": {"recipient": "Mavuno Animal Nutrition", "pathway": "ANIMAL_FEED", "days_ago": 3},
    "Canned Peaches": {"recipient": "Shanti Nivas Shelter Kitchen", "pathway": "DONATION", "days_ago": 27},
    "Frozen Vegetable Mix": {"recipient": "No Hungry Child Foundation", "pathway": "DONATION", "days_ago": 21},
    "Dry Penne Pasta": {"recipient": "City Harvest Rescue", "pathway": "DONATION", "days_ago": 34},
    "Canned Chickpeas": {"recipient": "City Harvest Rescue", "pathway": "DONATION", "days_ago": 19},
}

# Open requests created a few hours ago. Pathway is what the requester sent.
PENDING_REQUESTS = {
    "Greek Yogurt": {"recipient": "Hope Food Bank", "pathway": "DONATION", "hours_ago": 3, "notes": "Cold chain maintained at 3 C. Pickup slot requested for this evening."},
    "Salmon Fillets": {"recipient": "Akshaya Patra Community Kitchen", "pathway": "DONATION", "hours_ago": 2, "notes": "Excellent condition, sealed packs. Needs a cold-storage pickup before 6 PM."},
    "Orange Juice": {"recipient": "Annamrita Foundation", "pathway": "DONATION", "hours_ago": 5, "notes": "Sealed cartons from today's stock rotation."},
    "Baby Spinach": {"recipient": None, "pathway": "HUMAN_REVIEW", "hours_ago": 4, "notes": "Condition recorded as Fair by the kitchen team. Requesting a human inspection before deciding between donation and composting."},
    "Butter Croissants": {"recipient": None, "pathway": "HUMAN_REVIEW", "hours_ago": 6, "notes": "Packaging looks intact but the recorded condition is Fair. Please confirm whether donation or composting is appropriate.", "inspection": "Check the packaging seal and record a closer condition note before closing the review."},
}

REJECTED_REQUEST = {
    "Frozen Burger Patties": {
        "recipient": "City Harvest Rescue",
        "pathway": "DONATION",
        "hours_ago": 50,
        "notes": "Frozen at -18 C throughout storage.",
        "decision": "Recipient cold storage was full at the requested pickup window. Re-submit with another cold-chain recipient or a later slot.",
    }
}


def _dt_days_ago(today: date, days_ago: int, hour: int = 10, minute: int = 0) -> datetime:
    return datetime.combine(today - timedelta(days=days_ago), time(hour, minute))


def _add_audit(
    db: Session,
    user: User | None,
    action: str,
    entity_type: str,
    entity_id: int | None,
    details: dict[str, Any],
    created_at: datetime,
) -> AuditLog:
    log = AuditLog(user_id=user.id if user else None, action=action, entity_type=entity_type, entity_id=entity_id, details=details, created_at=created_at)
    db.add(log)
    return log


def seed_database(db: Session, force: bool = False) -> dict[str, Any]:
    """Populate a fresh database. Returns a summary; skips if users exist unless force."""
    if db.query(User).count() > 0 and not force:
        return {"skipped": True, "reason": "Database already has users."}

    now = utcnow()
    today = date.today()

    # ---- Users ------------------------------------------------------------
    users: dict[str, User] = {}
    for account in DEMO_ACCOUNTS:
        created = now - timedelta(days=account["days_ago"])
        user = User(
            email=account["email"],
            password_hash=hash_password(account["password"]),
            full_name=account["full_name"],
            organization_name=account["organization_name"],
            role=account["role"],
            created_at=created,
        )
        db.add(user)
        users[account["role"]] = user
    db.flush()
    admin, business, retailer, ngo = users["admin"], users["business"], users["retailer"], users["ngo"]

    for user in users.values():
        _add_audit(
            db, user, "USER_REGISTERED", "user", user.id,
            {"organization_name": user.organization_name, "role": user.role, "full_name": user.full_name},
            user.created_at,
        )
        notify(
            db,
            "Welcome to ShelfLife AI 2.0",
            f"{user.full_name}, your {user.organization_name} workspace is ready.",
            severity="success",
            type="welcome",
            user_id=user.id,
            created_at=user.created_at,
            is_read=True,
        )

    # ---- Recipients -------------------------------------------------------
    recipients: dict[str, Recipient] = {}
    for spec in RECIPIENTS:
        address, lat, lng = LOCATIONS[spec["area"]]
        recipient = Recipient(
            name=spec["name"],
            org_type=spec["org_type"],
            contact_email=spec["contact_email"],
            phone=spec["phone"],
            address=address,
            latitude=lat,
            longitude=lng,
            accepted_categories=spec["accepted_categories"],
            accepted_pathways=spec["accepted_pathways"],
            required_quantity_kg=spec["required_quantity_kg"],
            max_capacity_kg=spec["max_capacity_kg"],
            current_load_kg=spec["current_load_kg"],
            has_cold_storage=spec["has_cold_storage"],
            operating_status=spec["operating_status"],
            operating_hours=spec["operating_hours"],
            created_at=now - timedelta(days=60),
        )
        db.add(recipient)
        recipients[spec["name"]] = recipient
    db.flush()

    retailer_suppliers = {"FrostLine Foods", "Annapurna Wholesale", "Cauvery Fruit Traders", "Aqua Pure Distributors", "Mediterra Imports", "Nandini Dairy Hub"}
    batch_meta: list[dict[str, Any]] = []

    for index, spec in enumerate(BATCHES, start=1):
        received = today + timedelta(days=spec["received_offset"])
        expiry = today + timedelta(days=spec["expiry_offset"])
        address, lat, lng = LOCATIONS[spec["area"]]
        owner = retailer if spec["supplier"] in retailer_suppliers else business
        created_at = _dt_days_ago(today, -spec["received_offset"], 9, index % 50) if spec["received_offset"] < 0 else now - timedelta(minutes=45)
        batch = FoodBatch(
            batch_code=f"SL-B-{index:04d}",
            food_name=spec["food_name"],
            category=spec["category"],
            quantity_kg=float(spec["quantity_kg"]),
            storage_type=spec["storage_type"],
            storage_temp_c=float(spec["storage_temp_c"]),
            condition=spec["condition"],
            received_date=received,
            expiry_date=expiry,
            location=address,
            latitude=lat,
            longitude=lng,
            supplier=spec["supplier"],
            status="Available",
            created_by=owner.id,
            created_at=created_at,
            updated_at=created_at,
        )
        db.add(batch)
        db.flush()
        _add_audit(
            db, owner, "BATCH_CREATED", "food_batch", batch.id,
            {"batch_code": batch.batch_code, "food_name": batch.food_name, "quantity_kg": batch.quantity_kg, "location": batch.location},
            created_at,
        )

        name = batch.food_name
        completed = COMPLETED.get(name)
        pending = PENDING_REQUESTS.get(name)
        rejected = REJECTED_REQUEST.get(name)

        circular = evaluate_circular(batch)
        risk = circular["risk"]
        rec_time = min(now, created_at + timedelta(minutes=20))
        approval_time: datetime | None = None
        decision_time: datetime | None = None
        status = "Available"
        approval: ApprovalRequest | None = None
        rec: RecoveryRecommendation | None = None
        completed_at: datetime | None = None

        if completed:
            days_ago = completed["days_ago"]
            completed_at = now - timedelta(hours=3) if days_ago == 0 else _dt_days_ago(today, days_ago, 15, 15)
            rec_time = completed_at - timedelta(hours=2)
            approval_time = completed_at - timedelta(hours=1, minutes=30)
            decision_time = completed_at
            status = "Recovered"
        elif pending:
            approval_time = now - timedelta(hours=pending["hours_ago"])
            rec_time = approval_time - timedelta(minutes=12)
            if "inspection" in pending:
                decision_time = approval_time + timedelta(minutes=50)
        elif rejected:
            approval_time = now - timedelta(hours=rejected["hours_ago"])
            rec_time = approval_time - timedelta(minutes=15)
            decision_time = approval_time + timedelta(hours=2)

        rec = RecoveryRecommendation(
            batch_id=batch.id,
            recommended_pathway=circular["recommended_pathway"],
            risk_score=circular["risk_score"],
            risk_level=circular["risk_level"],
            reason=circular["reason"],
            alternatives=circular["alternatives"],
            eligibility_status=circular["eligibility_status"],
            factors=circular["factors"],
            human_approval_required=True,
            created_by=owner.id,
            created_at=rec_time,
        )
        db.add(rec)
        db.flush()
        _add_audit(
            db, owner, "RECOMMENDATION_GENERATED", "recovery_recommendation", rec.id,
            {"batch_id": batch.id, "batch_code": batch.batch_code, "food_name": name, "pathway": rec.recommended_pathway, "risk_score": rec.risk_score, "risk_level": rec.risk_level},
            rec_time,
        )

        if completed:
            recipient = recipients[completed["recipient"]]
            pathway = completed["pathway"]
            approval = ApprovalRequest(
                batch_id=batch.id, recommendation_id=rec.id, recipient_id=recipient.id, requested_by=owner.id,
                pathway=pathway, status="Approved", notes="Seeded recovery request prepared from the Circular AI recommendation.",
                decision_notes="Approved after review of risk factors, batch condition and recipient eligibility.",
                reviewed_by=admin.id, created_at=approval_time, reviewed_at=decision_time,
            )
            batch.status = "Recovered"
            batch.updated_at = decision_time
        elif pending:
            recipient = recipients[pending["recipient"]] if pending["recipient"] else None
            if "inspection" in pending:
                approval = ApprovalRequest(
                    batch_id=batch.id, recommendation_id=rec.id, recipient_id=None, requested_by=owner.id,
                    pathway=pending["pathway"], status="Inspection Requested", notes=pending["notes"],
                    decision_notes=pending["inspection"], reviewed_by=admin.id, created_at=approval_time, reviewed_at=None,
                )
            else:
                approval = ApprovalRequest(
                    batch_id=batch.id, recommendation_id=rec.id, recipient_id=recipient.id if recipient else None,
                    requested_by=owner.id, pathway=pending["pathway"], status="Pending", notes=pending["notes"],
                    created_at=approval_time,
                )
        elif rejected:
            recipient = recipients[rejected["recipient"]]
            approval = ApprovalRequest(
                batch_id=batch.id, recommendation_id=rec.id, recipient_id=recipient.id, requested_by=owner.id,
                pathway=rejected["pathway"], status="Rejected", notes=rejected["notes"], decision_notes=rejected["decision"],
                reviewed_by=admin.id, created_at=approval_time, reviewed_at=decision_time,
            )

        if approval is not None:
            db.add(approval)
            db.flush()
            _add_audit(
                db, owner, "APPROVAL_REQUESTED", "approval_request", approval.id,
                {"batch_id": batch.id, "batch_code": batch.batch_code, "food_name": name, "pathway": approval.pathway, "recipient_id": approval.recipient_id, "recipient_name": approval.recipient.name if approval.recipient else None, "risk_score": circular["risk_score"], "notes": approval.notes},
                approval_time,
            )
            if completed:
                recipient = approval.recipient
                assert recipient is not None and completed_at is not None
                co2 = impact_for_kg(completed["pathway"], batch.quantity_kg)
                transaction = RecoveryTransaction(
                    batch_id=batch.id, recommendation_id=rec.id, approval_request_id=approval.id, recipient_id=recipient.id,
                    pathway=completed["pathway"], quantity_kg=batch.quantity_kg, co2_avoided_kg=co2, status="Completed",
                    completed_at=completed_at, created_at=completed_at,
                )
                db.add(transaction)
                recipient.current_load_kg = min(recipient.max_capacity_kg, recipient.current_load_kg + batch.quantity_kg)
                _add_audit(
                    db, admin, "APPROVAL_APPROVED", "approval_request", approval.id,
                    {"batch_id": batch.id, "batch_code": batch.batch_code, "food_name": name, "pathway": completed["pathway"], "quantity_kg": batch.quantity_kg, "co2_avoided_kg": co2, "recipient_id": recipient.id, "recipient_name": recipient.name, "decision_notes": approval.decision_notes},
                    completed_at,
                )
                notify(
                    db,
                    f"Recovery recorded: {name}",
                    f"{batch.batch_code} ({batch.quantity_kg:g} kg) was recovered through {PATHWAY_META[completed['pathway']]['label']} with {recipient.name}. Estimated CO2e avoided: {co2:g} kg.",
                    severity="success", type="recovery_approved", batch_id=batch.id,
                    created_at=completed_at, is_read=(completed_at < now - timedelta(days=3)),
                )
            elif pending and "inspection" in pending:
                _add_audit(
                    db, admin, "INSPECTION_REQUESTED", "approval_request", approval.id,
                    {"batch_id": batch.id, "batch_code": batch.batch_code, "food_name": name, "pathway": approval.pathway, "decision_notes": approval.decision_notes},
                    decision_time,
                )
            elif rejected:
                _add_audit(
                    db, admin, "APPROVAL_REJECTED", "approval_request", approval.id,
                    {"batch_id": batch.id, "batch_code": batch.batch_code, "food_name": name, "pathway": approval.pathway, "decision_notes": approval.decision_notes},
                    decision_time,
                )

        batch_meta.append(
            {
                "batch": batch, "spec": spec, "circular": circular, "risk": risk, "rec": rec, "approval": approval,
                "completed": completed, "pending": pending, "rejected": rejected, "owner": owner,
            }
        )

    db.flush()

    # ---- Notifications for the live state ---------------------------------
    for meta in batch_meta:
        batch: FoodBatch = meta["batch"]
        name = batch.food_name
        pending = meta["pending"]
        rejected = meta["rejected"]
        risk = evaluate_risk(batch, today=today)

        if pending:
            approval = meta["approval"]
            pathway_label = PATHWAY_META[pending["pathway"]]["label"]
            if pending["pathway"] == "HUMAN_REVIEW":
                if "inspection" in pending:
                    notify(
                        db, f"Inspection requested: {name}",
                        f"Administrator {admin.full_name} asked for more inspection of {batch.batch_code} before closing the human review. Note: {pending['inspection']}",
                        severity="warning", type="inspection_requested", batch_id=batch.id, user_id=meta["owner"].id,
                        created_at=approval.created_at + timedelta(minutes=50),
                    )
                else:
                    notify(
                        db, f"Human review needed: {name}",
                        f"{meta['owner'].full_name} asked for a human review of {batch.batch_code} ({batch.quantity_kg:g} kg). Recorded condition is {batch.condition}. Risk score {risk['score']:g} ({risk['level']}).",
                        severity="warning", type="approval_requested", batch_id=batch.id, audience_role="admin",
                        created_at=pending["_created"] if "_created" in pending else approval.created_at,
                    )
            else:
                recipient = meta["approval"].recipient
                notify(
                    db, f"Approval needed: {name}",
                    f"{meta['owner'].full_name} ({meta['owner'].organization_name}) sent {batch.batch_code} ({batch.quantity_kg:g} kg) for {pathway_label} approval"
                    + (f" with {recipient.name}" if recipient else "")
                    + f". Risk score {risk['score']:g} ({risk['level']}).",
                    severity="warning", type="approval_requested", batch_id=batch.id, audience_role="admin",
                    created_at=approval.created_at,
                )
        elif rejected:
            approval = meta["approval"]
            notify(
                db, f"Recovery request rejected: {name}",
                f"Administrator {admin.full_name} rejected the {PATHWAY_META[rejected['pathway']]['label']} request for {batch.batch_code}. Reason: {rejected['decision']}",
                severity="warning", type="recovery_rejected", batch_id=batch.id, user_id=meta["owner"].id,
                created_at=approval.reviewed_at or approval.created_at,
            )
        elif batch.status == "Available":
            if risk["level"] in {"High", "Critical"}:
                notify(
                    db, f"{risk['level']} risk: {name}",
                    f"{batch.batch_code} ({batch.quantity_kg:g} kg) scored {risk['score']:g} ({risk['level']}). Recommended pathway: {meta['circular']['pathway_label']}. {risk['immediate_action']}",
                    severity="critical" if risk["level"] == "Critical" else "warning", type="high_risk_batch", batch_id=batch.id,
                    created_at=now - timedelta(hours=1 + (batch.id % 4), minutes=10 * (batch.id % 5)),
                )
            elif 0 <= risk["remaining_days"] <= 3:
                notify(
                    db, f"Expiry approaching: {name}",
                    f"{batch.batch_code} ({batch.quantity_kg:g} kg) has {risk['remaining_days']} day(s) of shelf life remaining. Run the Circular AI engine and request approval before it becomes high risk.",
                    severity="info", type="approaching_expiry", batch_id=batch.id,
                    created_at=now - timedelta(hours=2, minutes=15 * (batch.id % 4)),
                )

    db.commit()
    return {
        "skipped": False,
        "users": db.query(User).count(),
        "recipients": db.query(Recipient).count(),
        "batches": db.query(FoodBatch).count(),
        "recommendations": db.query(RecoveryRecommendation).count(),
        "approvals": db.query(ApprovalRequest).count(),
        "transactions": db.query(RecoveryTransaction).count(),
        "notifications": db.query(Notification).count(),
        "audit_logs": db.query(AuditLog).count(),
    }


def main() -> None:  # pragma: no cover - CLI entry point
    parser = argparse.ArgumentParser(description="Seed ShelfLife AI 2.0 demo data")
    parser.add_argument("--reset", action="store_true", help="Drop all tables before seeding")
    args = parser.parse_args()

    if args.reset:
        from .database import Base
        from . import models  # noqa: F401

        Base.metadata.drop_all(bind=engine)
    init_db()
    with SessionLocal() as session:
        summary = seed_database(session)
    print(summary)
    print("Demo accounts:")
    for item in DEMO_ACCOUNTS:
        print(f"  {ROLE_LABELS[item['role']]:24s} {item['email']} / {item['password']}")


if __name__ == "__main__":  # pragma: no cover
    main()
