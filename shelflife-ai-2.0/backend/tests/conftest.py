"""Pytest fixtures: every test gets an isolated in-memory SQLite database."""
from __future__ import annotations

import itertools
from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.main import create_app
from app.models import Recipient, User
from app.seed import seed_database
from app.utils.security import hash_password


@pytest.fixture()
def engine():
    test_engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
        future=True,
    )

    @event.listens_for(test_engine, "connect")
    def _fk_on(dbapi_connection, _record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    Base.metadata.create_all(bind=test_engine)
    yield test_engine
    Base.metadata.drop_all(bind=test_engine)
    test_engine.dispose()


@pytest.fixture()
def session_factory(engine):
    return sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


@pytest.fixture()
def client(engine, session_factory):
    application = create_app(auto_seed=False)

    def override_get_db():
        db = session_factory()
        try:
            yield db
        finally:
            db.close()

    application.dependency_overrides[get_db] = override_get_db
    with TestClient(application) as test_client:
        yield test_client


@pytest.fixture()
def seeded_client(client, session_factory):
    with session_factory() as db:
        seed_database(db)
    return client


@pytest.fixture()
def login():
    def _login(client: TestClient, email: str, password: str = "Passw0rd!") -> dict[str, str]:
        response = client.post("/api/auth/login", json={"email": email, "password": password})
        assert response.status_code == 200, response.text
        return {"Authorization": f"Bearer {response.json()['access_token']}"}

    return _login


@pytest.fixture()
def create_user(session_factory):
    counter = itertools.count(1)

    def _create(role: str = "business", email: str | None = None, password: str = "Passw0rd1", **extra) -> User:
        number = next(counter)
        user = User(
            email=email or f"{role}{number}@example.com",
            password_hash=hash_password(password),
            full_name=extra.pop("full_name", f"Test {role.title()} {number}"),
            organization_name=extra.pop("organization_name", f"Test Org {number}"),
            role=role,
            **extra,
        )
        with session_factory() as db:
            db.add(user)
            db.commit()
            db.refresh(user)
        return user

    return _create


@pytest.fixture()
def add_recipient(session_factory):
    counter = itertools.count(1)

    def _add(**overrides) -> Recipient:
        number = next(counter)
        defaults = dict(
            name=f"Test Recipient {number}",
            org_type="Food Bank",
            contact_email=f"recipient{number}@example.com",
            phone="+91 80 0000 0000",
            address="Indiranagar, Bengaluru",
            latitude=12.9719,
            longitude=77.6412,
            accepted_categories=["Produce", "Bakery", "Dairy", "Prepared Meals", "Pantry", "Beverages"],
            accepted_pathways=["DONATION"],
            required_quantity_kg=20,
            max_capacity_kg=500,
            current_load_kg=100,
            has_cold_storage=True,
            operating_status="Active",
            operating_hours="09:00 - 18:00",
        )
        defaults.update(overrides)
        recipient = Recipient(**defaults)
        with session_factory() as db:
            db.add(recipient)
            db.commit()
            db.refresh(recipient)
        return recipient

    return _add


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
