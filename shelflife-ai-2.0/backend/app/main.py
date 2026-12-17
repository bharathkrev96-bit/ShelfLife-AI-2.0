"""ShelfLife AI 2.0 FastAPI application entry point.

Run from the backend folder:
    uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
"""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from .config import settings
from .database import SessionLocal, init_db
from .routes import (
    analytics,
    approvals,
    auth,
    circular_engine,
    dashboard,
    inventory,
    notifications,
    public,
    recipients,
    risk,
)
from .seed import seed_database

logger = logging.getLogger("shelflife")
logging.basicConfig(level=logging.INFO)


def create_app(auto_seed: bool | None = None) -> FastAPI:
    should_seed = settings.auto_seed if auto_seed is None else auto_seed

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        init_db()
        if should_seed:
            with SessionLocal() as db:
                summary = seed_database(db)
                if summary.get("skipped"):
                    logger.info("Seed skipped: database already contains users.")
                else:
                    logger.info("Demo database seeded: %s", summary)
        yield

    application = FastAPI(
        title="ShelfLife AI 2.0 API",
        version="2.0.0",
        description=(
            "Intelligent Food Recovery & Circular Resource Optimization Platform.\n\n"
            "**Promise:** Predict expiry. Decide recovery. Connect recipients. Measure impact.\n\n"
            "The risk score and recovery pathways are transparent rule-based assessments. "
            "They are not food-safety certificates. Every donation needs human approval."
        ),
        lifespan=lifespan,
        docs_url="/docs",
        redoc_url="/redoc",
        openapi_url="/openapi.json",
    )
    application.state.auto_seed = should_seed

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_origin_regex=r"https?://(localhost|127\.0\.0\.1)(:\d+)?",
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    prefix = settings.api_prefix
    for router in (
        public.router,
        auth.router,
        dashboard.router,
        inventory.router,
        risk.router,
        circular_engine.router,
        recipients.router,
        approvals.router,
        analytics.router,
        notifications.router,
    ):
        application.include_router(router, prefix=prefix)

    @application.get("/", tags=["Public"], summary="API root")
    def root():
        return {
            "name": settings.app_name,
            "tagline": "Every Food Has a Future.",
            "api": prefix,
            "docs": "/docs",
            "health": f"{prefix}/health",
        }

    @application.exception_handler(StarletteHTTPException)
    async def http_exception_handler(_request: Request, exc: StarletteHTTPException):
        detail = exc.detail if isinstance(exc.detail, str) else "Request failed."
        return JSONResponse(status_code=exc.status_code, content={"detail": detail}, headers=getattr(exc, "headers", None))

    @application.exception_handler(RequestValidationError)
    async def validation_exception_handler(_request: Request, exc: RequestValidationError):
        messages = []
        for error in exc.errors():
            location = ".".join(str(part) for part in error.get("loc", []) if part not in {"body", "query", "path"})
            msg = error.get("msg", "Invalid value")
            messages.append(f"{location}: {msg}" if location else msg)
        return JSONResponse(
            status_code=422,
            content={"detail": "; ".join(messages) or "Validation failed.", "errors": json_safe(exc.errors())},
        )

    @application.exception_handler(Exception)
    async def unhandled_exception_handler(_request: Request, exc: Exception):
        logger.exception("Unhandled API error: %s", exc)
        return JSONResponse(
            status_code=500,
            content={"detail": "An unexpected server error occurred. Check the API log and try again."},
        )

    return application


def json_safe(value):
    """Make Pydantic error contexts JSON serializable (they can contain exceptions)."""
    if isinstance(value, dict):
        return {str(k): json_safe(v) for k, v in value.items() if k != "ctx"}
    if isinstance(value, (list, tuple)):
        return [json_safe(v) for v in value]
    if isinstance(value, (str, int, float, bool)) or value is None:
        return value
    return str(value)


app = create_app()
