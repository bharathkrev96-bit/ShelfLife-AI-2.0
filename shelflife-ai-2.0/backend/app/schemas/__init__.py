"""Pydantic request schemas with strict validation for the public API."""
from __future__ import annotations

import re
from datetime import date
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from ..services.rules import CATEGORY_RULES, CONDITIONS, PATHWAYS, STORAGE_TYPES

EmailPattern = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

Category = Literal["Produce", "Bakery", "Dairy", "Meat & Seafood", "Prepared Meals", "Pantry", "Frozen Foods", "Beverages"]
StorageType = Literal["Refrigerated", "Frozen", "Ambient"]
Condition = Literal["Excellent", "Good", "Fair", "Poor", "Spoiled"]
Pathway = Literal["DONATION", "COMPOST", "BIOGAS", "ANIMAL_FEED", "HUMAN_REVIEW"]
RegisterRole = Literal["business", "retailer", "ngo"]


def _validate_email(value: str) -> str:
    value = value.strip().lower()
    if not EmailPattern.match(value) or len(value) > 255:
        raise ValueError("Enter a valid email address.")
    return value


class RegisterRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    full_name: str = Field(min_length=2, max_length=120)
    organization_name: str = Field(min_length=2, max_length=160)
    email: str = Field(max_length=255)
    password: str = Field(min_length=8, max_length=128)
    role: RegisterRole = "business"

    @field_validator("email")
    @classmethod
    def email_valid(cls, value: str) -> str:
        return _validate_email(value)

    @field_validator("password")
    @classmethod
    def password_strong(cls, value: str) -> str:
        if not re.search(r"[A-Za-z]", value) or not re.search(r"\d", value):
            raise ValueError("Password must contain at least one letter and one number.")
        return value


class LoginRequest(BaseModel):
    email: str = Field(max_length=255)
    password: str = Field(min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def email_valid(cls, value: str) -> str:
        return _validate_email(value)


class BatchBase(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    food_name: str = Field(min_length=2, max_length=120)
    category: Category
    quantity_kg: float = Field(gt=0, le=100000)
    storage_type: StorageType
    storage_temp_c: float = Field(ge=-40, le=60)
    condition: Condition
    received_date: date
    expiry_date: date
    location: str = Field(min_length=2, max_length=160)
    latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    longitude: Optional[float] = Field(default=None, ge=-180, le=180)
    supplier: str = Field(min_length=2, max_length=160)

    @model_validator(mode="after")
    def expiry_after_received(self):
        if self.expiry_date < self.received_date:
            raise ValueError("Expiry date cannot be before the received date.")
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("Provide both latitude and longitude, or neither.")
        return self


class BatchCreate(BatchBase):
    pass


class BatchUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    food_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    category: Optional[Category] = None
    quantity_kg: Optional[float] = Field(default=None, gt=0, le=100000)
    storage_type: Optional[StorageType] = None
    storage_temp_c: Optional[float] = Field(default=None, ge=-40, le=60)
    condition: Optional[Condition] = None
    received_date: Optional[date] = None
    expiry_date: Optional[date] = None
    location: Optional[str] = Field(default=None, min_length=2, max_length=160)
    latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    longitude: Optional[float] = Field(default=None, ge=-180, le=180)
    supplier: Optional[str] = Field(default=None, min_length=2, max_length=160)


class MatchingRequest(BaseModel):
    pathway: Optional[Pathway] = None
    limit: int = Field(default=6, ge=1, le=20)


class ApprovalCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    batch_id: int = Field(gt=0)
    recipient_id: Optional[int] = Field(default=None, gt=0)
    pathway: Optional[Pathway] = None
    notes: Optional[str] = Field(default=None, max_length=1000)


class ApprovalDecision(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    notes: Optional[str] = Field(default=None, max_length=1000)


class RejectionDecision(ApprovalDecision):
    notes: str = Field(min_length=3, max_length=1000)


def schema_metadata() -> dict:
    """Small helper used by docs and tests."""
    return {
        "categories": list(CATEGORY_RULES),
        "conditions": list(CONDITIONS),
        "storage_types": list(STORAGE_TYPES),
        "pathways": list(PATHWAYS),
    }
