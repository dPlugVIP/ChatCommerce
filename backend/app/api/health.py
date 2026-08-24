from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from redis.exceptions import RedisError
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.db.session import get_db_session
from app.integrations.redis import make_redis_client


class HealthResponse(BaseModel):
    status: Literal["ok"]


router = APIRouter(prefix="/health", tags=["health"])


@router.get("/live", response_model=HealthResponse)
async def live() -> HealthResponse:
    return HealthResponse(status="ok")


@router.get("/ready", response_model=HealthResponse)
async def ready(
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> HealthResponse:
    try:
        await db.execute(text("SELECT 1"))
        redis = make_redis_client(settings)
        if redis is None:
            raise RedisError("Redis is not configured")
        try:
            await redis.ping()
        finally:
            await redis.aclose()
    except (SQLAlchemyError, RedisError) as exc:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Service is not ready") from exc
    return HealthResponse(status="ok")
