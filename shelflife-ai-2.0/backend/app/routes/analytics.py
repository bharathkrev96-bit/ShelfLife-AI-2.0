"""Environmental impact analytics routes (pandas aggregation)."""
from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import User
from ..services.impact_engine import build_impact_analytics
from .deps import get_current_user

router = APIRouter(tags=["Impact Analytics"])


@router.get("/analytics/impact", summary="Environmental impact estimates and trends")
def impact_analytics(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    analytics = build_impact_analytics(db)
    from ..models import Recipient

    analytics["active_recipients"] = (
        db.query(Recipient).filter(Recipient.operating_status.in_(["Active", "Limited"])).count()
    )
    return analytics
