"""Runtime configuration for ShelfLife AI 2.0.

All values can be overridden with environment variables. The defaults are
safe for a local hackathon demo. Change JWT_SECRET before any real deployment.
"""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path


def _load_backend_env() -> None:
    """Load backend/.env (if present) without overriding real environment variables."""
    env_file = Path(__file__).resolve().parents[1] / ".env"
    if not env_file.exists():
        return
    try:
        from dotenv import load_dotenv
    except ImportError:  # pragma: no cover - python-dotenv is in requirements.txt
        return
    load_dotenv(env_file, override=False)


_load_backend_env()


def _bool_env(name: str, default: bool) -> bool:
    raw = os.getenv(name)
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


@dataclass
class Settings:
    app_name: str = "ShelfLife AI 2.0"
    api_prefix: str = "/api"
    database_url: str = field(default_factory=lambda: os.getenv("DATABASE_URL", "sqlite:///./shelflife.db"))
    jwt_secret: str = field(default_factory=lambda: os.getenv("JWT_SECRET", "shelflife-dev-secret-change-before-deploy"))
    jwt_algorithm: str = "HS256"
    access_token_minutes: int = field(default_factory=lambda: int(os.getenv("ACCESS_TOKEN_MINUTES", "720")))
    auto_seed: bool = field(default_factory=lambda: _bool_env("AUTO_SEED", True))
    cors_origins: list[str] = field(
        default_factory=lambda: [
            item.strip()
            for item in os.getenv(
                "CORS_ORIGINS",
                "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173",
            ).split(",")
            if item.strip()
        ]
    )


settings = Settings()
