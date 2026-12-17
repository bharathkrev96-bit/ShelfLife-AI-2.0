"""Authentication routes: register, login and current profile."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import User
from ..schemas import LoginRequest, RegisterRequest
from ..services.presenters import audit, notify, serialize_user
from ..utils.security import create_access_token, hash_password, verify_password
from .deps import get_current_user

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _auth_response(user: User) -> dict:
    return {
        "access_token": create_access_token(user.id, user.role),
        "token_type": "bearer",
        "user": serialize_user(user),
    }


@router.post("/register", status_code=status.HTTP_201_CREATED, summary="Register a partner account")
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    existing = db.query(User).filter(User.email == payload.email).first()
    if existing:
        raise HTTPException(status_code=409, detail="An account with this email already exists. Sign in instead.")
    user = User(
        email=payload.email,
        password_hash=hash_password(payload.password),
        full_name=payload.full_name,
        organization_name=payload.organization_name,
        role=payload.role,
    )
    db.add(user)
    db.flush()
    audit(
        db,
        user,
        "USER_REGISTERED",
        "user",
        user.id,
        {"organization_name": user.organization_name, "role": user.role, "full_name": user.full_name},
    )
    notify(
        db,
        "Welcome to ShelfLife AI 2.0",
        f"{user.full_name}, your {user.organization_name} workspace is ready. Add a surplus batch or explore the live dashboard.",
        severity="success",
        type="welcome",
        user_id=user.id,
    )
    db.commit()
    db.refresh(user)
    return _auth_response(user)


@router.post("/login", summary="Log in and receive a bearer token")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email).first()
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Incorrect email or password.")
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="This account is inactive. Contact an administrator.")
    return _auth_response(user)


@router.get("/me", summary="Get the signed-in user")
def me(user: User = Depends(get_current_user)):
    return {"user": serialize_user(user)}
