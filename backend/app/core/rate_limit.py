import hashlib

import structlog
from fastapi import HTTPException, Request, status
from redis.exceptions import RedisError

from app.core.config import Settings
from app.integrations.redis import make_redis_client

logger = structlog.get_logger(__name__)


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.rsplit(",", 1)[-1].strip()
    return request.client.host if request.client else "unknown"


async def enforce_rate_limit(
    request: Request,
    settings: Settings,
    namespace: str,
    *,
    limit: int,
    window_seconds: int,
    identity: str = "",
) -> None:
    client = make_redis_client(settings)
    if client is None:
        if settings.app_env == "production":
            raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Security service unavailable")
        return

    subjects = [f"ip:{_client_ip(request)}"]
    if identity:
        identity_hash = hashlib.sha256(identity.lower().strip().encode()).hexdigest()
        subjects.append(f"identity:{identity_hash}")
    keys = [f"rate-limit:{namespace}:{subject}" for subject in subjects]
    try:
        async with client.pipeline(transaction=True) as pipeline:
            for key in keys:
                pipeline.incr(key)
                pipeline.ttl(key)
            results = await pipeline.execute()
        retry_after = 0
        exceeded = False
        for index, key in enumerate(keys):
            count = int(results[index * 2])
            ttl = int(results[index * 2 + 1])
            if count == 1 or ttl < 0:
                await client.expire(key, window_seconds)
                ttl = window_seconds
            exceeded = exceeded or count > limit
            retry_after = max(retry_after, ttl)
        if exceeded:
            raise HTTPException(
                status.HTTP_429_TOO_MANY_REQUESTS,
                "Too many requests. Try again later.",
                headers={"Retry-After": str(max(retry_after, 1))},
            )
    except HTTPException:
        raise
    except RedisError as exc:
        logger.error("rate_limit_unavailable", namespace=namespace, error=str(exc))
        if settings.app_env == "production":
            raise HTTPException(
                status.HTTP_503_SERVICE_UNAVAILABLE, "Security service unavailable"
            ) from exc
    finally:
        await client.aclose()
