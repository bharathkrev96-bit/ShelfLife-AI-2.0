"""Transparent, configurable rules for ShelfLife AI 2.0.

These rules are deliberately readable and deterministic. They support human
decisions; they do not certify food safety and they are not a trained model.
"""
from __future__ import annotations

import os
from dataclasses import dataclass
from typing import Any

RISK_DISCLAIMER = (
    "This rule-based assessment supports decisions. It is not a food-safety certificate "
    "or a trained machine-learning prediction. A qualified person must confirm fitness "
    "before any donation or recovery action."
)

IMPACT_DISCLAIMER = (
    "Environmental values are planning estimates from configurable emission factors. "
    "They are not independently verified measurements or audited carbon credits."
)

PATHWAYS: tuple[str, ...] = ("DONATION", "COMPOST", "BIOGAS", "ANIMAL_FEED", "HUMAN_REVIEW")
NON_REVIEW_PATHWAYS: tuple[str, ...] = ("DONATION", "COMPOST", "BIOGAS", "ANIMAL_FEED")
PATHWAY_META: dict[str, dict[str, str]] = {
    "DONATION": {
        "label": "Donation",
        "description": "Redirect edible surplus to a food bank, NGO or community kitchen.",
        "icon": "heart",
    },
    "COMPOST": {
        "label": "Compost",
        "description": "Return suitable organic material to soil through a composting facility.",
        "icon": "sprout",
    },
    "BIOGAS": {
        "label": "Biogas",
        "description": "Process suitable organic waste at an approved biogas facility.",
        "icon": "flame",
    },
    "ANIMAL_FEED": {
        "label": "Animal Feed",
        "description": "Use only where local law permits it and an approved operator accepts the material.",
        "icon": "wheat",
    },
    "HUMAN_REVIEW": {
        "label": "Human Review",
        "description": "Pause the decision and send the batch to a qualified reviewer.",
        "icon": "shield",
    },
}

STORAGE_TYPES: tuple[str, ...] = ("Refrigerated", "Frozen", "Ambient")
CONDITIONS: tuple[str, ...] = ("Excellent", "Good", "Fair", "Poor", "Spoiled")
CONDITION_POINTS: dict[str, float] = {"Excellent": 0, "Good": 4, "Fair": 14, "Poor": 24, "Spoiled": 45}
RISK_LEVELS: tuple[str, ...] = ("Low", "Medium", "High", "Critical")
DONATION_MAX_RISK = 49.9
ROLE_LABELS: dict[str, str] = {
    "business": "Food Business",
    "retailer": "Supermarket / Retailer",
    "ngo": "NGO / Food Bank",
    "admin": "Administrator",
}
DONATION_RECIPIENT_TYPES: tuple[str, ...] = ("Food Bank", "NGO", "Community Kitchen")


@dataclass(frozen=True)
class CategoryRule:
    typical_shelf_life_days: int
    temperature_ranges: dict[str, tuple[float, float]]
    allowed_storage: tuple[str, ...]
    cold_chain_required: bool
    donation_allowed: bool
    compost_allowed: bool
    biogas_allowed: bool
    animal_feed_allowed: bool
    note: str


CATEGORY_RULES: dict[str, CategoryRule] = {
    "Produce": CategoryRule(
        typical_shelf_life_days=7,
        temperature_ranges={"Refrigerated": (1.0, 6.0), "Ambient": (8.0, 24.0), "Frozen": (-20.0, -16.0)},
        allowed_storage=("Refrigerated", "Ambient", "Frozen"),
        cold_chain_required=False,
        donation_allowed=True,
        compost_allowed=True,
        biogas_allowed=True,
        animal_feed_allowed=False,
        note="Fresh fruit and vegetables. Keep cool; ambient storage is acceptable for short holds.",
    ),
    "Bakery": CategoryRule(
        typical_shelf_life_days=5,
        temperature_ranges={"Ambient": (10.0, 25.0), "Refrigerated": (1.0, 8.0), "Frozen": (-20.0, -16.0)},
        allowed_storage=("Ambient", "Refrigerated", "Frozen"),
        cold_chain_required=False,
        donation_allowed=True,
        compost_allowed=True,
        biogas_allowed=True,
        animal_feed_allowed=True,
        note="Bakery items. Animal feed is considered only for unspoiled batches through approved operators where permitted.",
    ),
    "Dairy": CategoryRule(
        typical_shelf_life_days=10,
        temperature_ranges={"Refrigerated": (0.0, 4.0), "Frozen": (-20.0, -16.0)},
        allowed_storage=("Refrigerated", "Frozen"),
        cold_chain_required=True,
        donation_allowed=True,
        compost_allowed=True,
        biogas_allowed=True,
        animal_feed_allowed=False,
        note="Cold chain is required. Ambient storage is a critical storage mismatch.",
    ),
    "Meat & Seafood": CategoryRule(
        typical_shelf_life_days=4,
        temperature_ranges={"Refrigerated": (0.0, 4.0), "Frozen": (-20.0, -16.0)},
        allowed_storage=("Refrigerated", "Frozen"),
        cold_chain_required=True,
        donation_allowed=True,
        compost_allowed=False,
        biogas_allowed=True,
        animal_feed_allowed=False,
        note="High-risk category. Cold chain is mandatory. Animal feed and composting are not allowed in this demo rule set.",
    ),
    "Prepared Meals": CategoryRule(
        typical_shelf_life_days=4,
        temperature_ranges={"Refrigerated": (0.0, 4.0), "Frozen": (-20.0, -16.0)},
        allowed_storage=("Refrigerated", "Frozen"),
        cold_chain_required=True,
        donation_allowed=True,
        compost_allowed=True,
        biogas_allowed=True,
        animal_feed_allowed=False,
        note="Cooked or assembled meals. Cold chain is required; animal feed is not allowed.",
    ),
    "Pantry": CategoryRule(
        typical_shelf_life_days=180,
        temperature_ranges={"Ambient": (10.0, 25.0), "Refrigerated": (1.0, 10.0)},
        allowed_storage=("Ambient", "Refrigerated"),
        cold_chain_required=False,
        donation_allowed=True,
        compost_allowed=True,
        biogas_allowed=True,
        animal_feed_allowed=False,
        note="Shelf-stable dry goods. Keep dry and within the listed temperature range.",
    ),
    "Frozen Foods": CategoryRule(
        typical_shelf_life_days=90,
        temperature_ranges={"Frozen": (-20.0, -16.0)},
        allowed_storage=("Frozen",),
        cold_chain_required=True,
        donation_allowed=True,
        compost_allowed=False,
        biogas_allowed=True,
        animal_feed_allowed=False,
        note="Must stay frozen at -18 C or below. A thawed batch is blocked from donation and sent to review.",
    ),
    "Beverages": CategoryRule(
        typical_shelf_life_days=14,
        temperature_ranges={"Ambient": (8.0, 25.0), "Refrigerated": (1.0, 8.0)},
        allowed_storage=("Ambient", "Refrigerated"),
        cold_chain_required=False,
        donation_allowed=True,
        compost_allowed=False,
        biogas_allowed=True,
        animal_feed_allowed=False,
        note="Sealed drinks. Ambient or refrigerated storage only; biogas is the organic fallback.",
    ),
}

IMPACT_FACTOR_DEFS: dict[str, dict[str, Any]] = {
    "DONATION": {
        "label": "Donation",
        "kg_co2e_per_kg": 2.5,
        "env_var": "IMPACT_FACTOR_DONATION",
        "description": "Avoided food production and supply-chain emissions for food that is eaten.",
    },
    "ANIMAL_FEED": {
        "label": "Animal Feed",
        "kg_co2e_per_kg": 1.2,
        "env_var": "IMPACT_FACTOR_ANIMAL_FEED",
        "description": "Avoided feed production and landfill emissions for legally permitted feed use.",
    },
    "COMPOST": {
        "label": "Compost",
        "kg_co2e_per_kg": 0.5,
        "env_var": "IMPACT_FACTOR_COMPOST",
        "description": "Avoided landfill methane for organic material returned to soil.",
    },
    "BIOGAS": {
        "label": "Biogas",
        "kg_co2e_per_kg": 0.7,
        "env_var": "IMPACT_FACTOR_BIOGAS",
        "description": "Avoided landfill methane and displaced energy from controlled digestion.",
    },
}


def get_impact_factors() -> dict[str, dict[str, Any]]:
    """Return emission factors with optional environment overrides."""
    factors: dict[str, dict[str, Any]] = {}
    for key, definition in IMPACT_FACTOR_DEFS.items():
        value = float(os.getenv(definition["env_var"], str(definition["kg_co2e_per_kg"])))
        factors[key] = {
            "pathway": key,
            "label": definition["label"],
            "kg_co2e_per_kg": value,
            "description": definition["description"],
            "source": f"Configurable planning factor ({definition['env_var']})",
            "is_estimate": True,
        }
    return factors


def impact_for_kg(pathway: str, quantity_kg: float) -> float:
    factors = get_impact_factors()
    factor = factors.get(pathway, {}).get("kg_co2e_per_kg", 0.0)
    return round(max(0.0, float(quantity_kg)) * factor, 2)


def risk_level_for(score: float) -> str:
    if score < 25:
        return "Low"
    if score < 50:
        return "Medium"
    if score < 75:
        return "High"
    return "Critical"


def get_category_rule(category: str) -> CategoryRule:
    return CATEGORY_RULES.get(category, CATEGORY_RULES["Pantry"])


def allowed_recovery_pathways(category: str) -> list[str]:
    rule = get_category_rule(category)
    options: list[str] = []
    if rule.donation_allowed:
        options.append("DONATION")
    if rule.compost_allowed:
        options.append("COMPOST")
    if rule.biogas_allowed:
        options.append("BIOGAS")
    if rule.animal_feed_allowed:
        options.append("ANIMAL_FEED")
    options.append("HUMAN_REVIEW")
    return options
