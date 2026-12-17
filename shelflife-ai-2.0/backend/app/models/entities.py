"""Database entities for ShelfLife AI 2.0.

Timestamps are stored as naive UTC for SQLite/PostgreSQL portability. The
frontend treats them as UTC when rendering relative times.
"""
from __future__ import annotations

from datetime import date, datetime, timezone
from typing import Any

from sqlalchemy import JSON, Boolean, Date, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from ..database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    organization_name: Mapped[str] = mapped_column(String(160), nullable=False)
    role: Mapped[str] = mapped_column(String(30), index=True, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)

    batches: Mapped[list["FoodBatch"]] = relationship(back_populates="creator")
    requests: Mapped[list["ApprovalRequest"]] = relationship(
        back_populates="requester", foreign_keys="ApprovalRequest.requested_by"
    )


class FoodBatch(Base):
    __tablename__ = "food_batches"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    batch_code: Mapped[str] = mapped_column(String(32), unique=True, index=True, nullable=False)
    food_name: Mapped[str] = mapped_column(String(120), nullable=False)
    category: Mapped[str] = mapped_column(String(40), index=True, nullable=False)
    quantity_kg: Mapped[float] = mapped_column(Float, nullable=False)
    storage_type: Mapped[str] = mapped_column(String(20), nullable=False)
    storage_temp_c: Mapped[float] = mapped_column(Float, nullable=False)
    condition: Mapped[str] = mapped_column(String(20), nullable=False)
    received_date: Mapped[date] = mapped_column(Date, nullable=False)
    expiry_date: Mapped[date] = mapped_column(Date, index=True, nullable=False)
    location: Mapped[str] = mapped_column(String(160), nullable=False)
    latitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    longitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    supplier: Mapped[str] = mapped_column(String(160), nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="Available", index=True, nullable=False)
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)

    creator: Mapped["User | None"] = relationship(back_populates="batches")
    recommendations: Mapped[list["RecoveryRecommendation"]] = relationship(
        back_populates="batch", cascade="all, delete-orphan", order_by="RecoveryRecommendation.created_at"
    )
    approvals: Mapped[list["ApprovalRequest"]] = relationship(back_populates="batch")
    transactions: Mapped[list["RecoveryTransaction"]] = relationship(back_populates="batch")


class Recipient(Base):
    __tablename__ = "recipients"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    org_type: Mapped[str] = mapped_column(String(40), index=True, nullable=False)
    contact_email: Mapped[str] = mapped_column(String(255), nullable=False)
    phone: Mapped[str] = mapped_column(String(40), nullable=False)
    address: Mapped[str] = mapped_column(String(220), nullable=False)
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    accepted_categories: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    accepted_pathways: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    required_quantity_kg: Mapped[float] = mapped_column(Float, default=0, nullable=False)
    max_capacity_kg: Mapped[float] = mapped_column(Float, nullable=False)
    current_load_kg: Mapped[float] = mapped_column(Float, default=0, nullable=False)
    has_cold_storage: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    operating_status: Mapped[str] = mapped_column(String(20), default="Active", nullable=False)
    operating_hours: Mapped[str] = mapped_column(String(80), default="09:00 - 18:00", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)

    approvals: Mapped[list["ApprovalRequest"]] = relationship(back_populates="recipient")
    transactions: Mapped[list["RecoveryTransaction"]] = relationship(back_populates="recipient")


class RecoveryRecommendation(Base):
    __tablename__ = "recovery_recommendations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    batch_id: Mapped[int] = mapped_column(ForeignKey("food_batches.id", ondelete="CASCADE"), index=True, nullable=False)
    recommended_pathway: Mapped[str] = mapped_column(String(30), nullable=False)
    risk_score: Mapped[float] = mapped_column(Float, nullable=False)
    risk_level: Mapped[str] = mapped_column(String(20), nullable=False)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    alternatives: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    eligibility_status: Mapped[str] = mapped_column(String(20), nullable=False)
    factors: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    human_approval_required: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)

    batch: Mapped["FoodBatch"] = relationship(back_populates="recommendations")
    approvals: Mapped[list["ApprovalRequest"]] = relationship(back_populates="recommendation")


class ApprovalRequest(Base):
    __tablename__ = "approval_requests"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    batch_id: Mapped[int] = mapped_column(ForeignKey("food_batches.id", ondelete="RESTRICT"), index=True, nullable=False)
    recommendation_id: Mapped[int | None] = mapped_column(
        ForeignKey("recovery_recommendations.id", ondelete="SET NULL"), nullable=True
    )
    recipient_id: Mapped[int | None] = mapped_column(ForeignKey("recipients.id", ondelete="SET NULL"), nullable=True)
    requested_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    pathway: Mapped[str] = mapped_column(String(30), nullable=False)
    status: Mapped[str] = mapped_column(String(30), default="Pending", index=True, nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    decision_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    reviewed_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    batch: Mapped["FoodBatch"] = relationship(back_populates="approvals")
    recommendation: Mapped["RecoveryRecommendation | None"] = relationship(back_populates="approvals")
    recipient: Mapped["Recipient | None"] = relationship(back_populates="approvals")
    requester: Mapped["User | None"] = relationship(back_populates="requests", foreign_keys=[requested_by])
    reviewer: Mapped["User | None"] = relationship(foreign_keys=[reviewed_by])
    transaction: Mapped["RecoveryTransaction | None"] = relationship(back_populates="approval_request", uselist=False)


class RecoveryTransaction(Base):
    __tablename__ = "recovery_transactions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    batch_id: Mapped[int] = mapped_column(ForeignKey("food_batches.id", ondelete="RESTRICT"), index=True, nullable=False)
    recommendation_id: Mapped[int | None] = mapped_column(
        ForeignKey("recovery_recommendations.id", ondelete="SET NULL"), nullable=True
    )
    approval_request_id: Mapped[int | None] = mapped_column(
        ForeignKey("approval_requests.id", ondelete="SET NULL"), unique=True, nullable=True
    )
    recipient_id: Mapped[int | None] = mapped_column(ForeignKey("recipients.id", ondelete="SET NULL"), nullable=True)
    pathway: Mapped[str] = mapped_column(String(30), index=True, nullable=False)
    quantity_kg: Mapped[float] = mapped_column(Float, nullable=False)
    co2_avoided_kg: Mapped[float] = mapped_column(Float, nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="Completed", nullable=False)
    completed_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)

    batch: Mapped["FoodBatch"] = relationship(back_populates="transactions")
    approval_request: Mapped["ApprovalRequest | None"] = relationship(back_populates="transaction")
    recipient: Mapped["Recipient | None"] = relationship(back_populates="transactions")


class Notification(Base):
    __tablename__ = "notifications"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    severity: Mapped[str] = mapped_column(String(20), default="info", nullable=False)
    type: Mapped[str] = mapped_column(String(40), default="system", nullable=False)
    batch_id: Mapped[int | None] = mapped_column(ForeignKey("food_batches.id", ondelete="SET NULL"), nullable=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=True)
    audience_role: Mapped[str | None] = mapped_column(String(30), nullable=True)
    is_read: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)

    batch: Mapped["FoodBatch | None"] = relationship()


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    action: Mapped[str] = mapped_column(String(60), index=True, nullable=False)
    entity_type: Mapped[str] = mapped_column(String(40), nullable=False)
    entity_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    details: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)

    user: Mapped["User | None"] = relationship()
