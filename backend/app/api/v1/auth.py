import secrets
import uuid
from datetime import UTC, datetime, timedelta

import structlog
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.schemas import (
    AuthInput,
    AuthResult,
    ChangePasswordInput,
    ForgotPasswordInput,
    RegisterInput,
    ResetPasswordInput,
    SessionView,
    UserView,
)
from app.core.config import Settings, get_settings
from app.core.rate_limit import enforce_rate_limit
from app.core.security import (
    bearer,
    create_session,
    get_current_user,
    hash_password,
    revoke_session,
    token_digest,
    verify_password,
)
from app.db.models import PasswordResetToken, Session, User
from app.db.session import get_db_session
from app.integrations.email import send_password_reset_email

router = APIRouter(prefix="/auth", tags=["auth"])
logger = structlog.get_logger(__name__)


def view(user: User) -> UserView:
    return UserView(id=user.id, name=user.display_name, email=user.email, role=user.role)


@router.post("/register", response_model=AuthResult, status_code=status.HTTP_201_CREATED)
async def register(
    payload: RegisterInput,
    request: Request,
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> AuthResult:
    email = payload.email.lower().strip()
    await enforce_rate_limit(
        request, settings, "register", limit=5, window_seconds=3600, identity=email
    )
    if await db.scalar(select(User.id).where(User.email == email)):
        raise HTTPException(status.HTTP_409_CONFLICT, "An account with this email already exists")
    user = User(
        email=email,
        display_name=payload.name.strip(),
        password_hash=hash_password(payload.password),
        role="customer",
    )
    db.add(user)
    await db.flush()
    token = await create_session(db, user, settings)
    return AuthResult(token=token, user=view(user))


@router.post("/login", response_model=AuthResult)
async def login(
    payload: AuthInput,
    request: Request,
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> AuthResult:
    email = payload.email.lower().strip()
    await enforce_rate_limit(
        request, settings, "login", limit=8, window_seconds=900, identity=email
    )
    user = await db.scalar(select(User).where(User.email == email))
    if not user or not user.is_active or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid email or password")
    token = await create_session(db, user, settings)
    return AuthResult(token=token, user=view(user))


@router.get("/session", response_model=UserView)
async def session(user: User = Depends(get_current_user)) -> UserView:
    return view(user)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> None:
    if credentials:
        await revoke_session(credentials.credentials, db, settings)


@router.post("/password/forgot", status_code=status.HTTP_202_ACCEPTED)
async def forgot_password(
    payload: ForgotPasswordInput,
    request: Request,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> dict[str, str]:
    email = payload.email.lower().strip()
    await enforce_rate_limit(
        request, settings, "password-forgot", limit=4, window_seconds=3600, identity=email
    )
    if not settings.smtp_host or not settings.smtp_from_email:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE, "Password recovery is not configured"
        )

    user = await db.scalar(select(User).where(User.email == email, User.is_active.is_(True)))
    if user and settings.session_secret:
        raw_token = secrets.token_urlsafe(48)
        await db.execute(
            update(PasswordResetToken)
            .where(
                PasswordResetToken.user_id == user.id,
                PasswordResetToken.used_at.is_(None),
            )
            .values(used_at=datetime.now(UTC))
        )
        db.add(
            PasswordResetToken(
                user_id=user.id,
                token_hash=token_digest(raw_token, settings.session_secret),
                expires_at=datetime.now(UTC)
                + timedelta(minutes=settings.password_reset_ttl_minutes),
            )
        )
        await db.commit()

        def deliver() -> None:
            try:
                send_password_reset_email(user.email, raw_token, settings)
            except Exception as exc:  # SMTP adapters expose multiple exception types
                logger.error("password_reset_email_failed", user_id=str(user.id), error=str(exc))

        background_tasks.add_task(deliver)

    return {"detail": "If that account exists, a reset link has been sent."}


@router.post("/password/reset", status_code=status.HTTP_204_NO_CONTENT)
async def reset_password(
    payload: ResetPasswordInput,
    request: Request,
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> None:
    await enforce_rate_limit(request, settings, "password-reset", limit=8, window_seconds=900)
    if not settings.session_secret:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Password reset unavailable")
    record = await db.scalar(
        select(PasswordResetToken).where(
            PasswordResetToken.token_hash == token_digest(payload.token, settings.session_secret),
            PasswordResetToken.used_at.is_(None),
            PasswordResetToken.expires_at > datetime.now(UTC),
        )
    )
    if not record:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Reset link is invalid or expired")
    user = await db.get(User, record.user_id)
    if not user or not user.is_active:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Reset link is invalid or expired")
    user.password_hash = hash_password(payload.password)
    record.used_at = datetime.now(UTC)
    await db.execute(
        update(Session)
        .where(Session.user_id == user.id, Session.revoked_at.is_(None))
        .values(revoked_at=datetime.now(UTC))
    )
    await db.commit()


@router.post("/password/change", status_code=status.HTTP_204_NO_CONTENT)
async def change_password(
    payload: ChangePasswordInput,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> None:
    await enforce_rate_limit(
        request, settings, "password-change", limit=5, window_seconds=900, identity=str(user.id)
    )
    if not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Current password is incorrect")
    user.password_hash = hash_password(payload.new_password)
    await db.execute(
        update(Session)
        .where(Session.user_id == user.id, Session.revoked_at.is_(None))
        .values(revoked_at=datetime.now(UTC))
    )
    await db.commit()


@router.get("/sessions", response_model=list[SessionView])
async def sessions(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> list[SessionView]:
    current_hash = (
        token_digest(credentials.credentials, settings.session_secret)
        if credentials and settings.session_secret
        else ""
    )
    records = await db.scalars(
        select(Session)
        .where(
            Session.user_id == user.id,
            Session.revoked_at.is_(None),
            Session.expires_at > datetime.now(UTC),
        )
        .order_by(Session.created_at.desc())
    )
    return [
        SessionView(
            id=record.id,
            created_at=record.created_at,
            expires_at=record.expires_at,
            current=record.token_hash == current_hash,
        )
        for record in records
    ]


@router.delete("/sessions/{session_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_session(
    session_id: uuid.UUID,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db_session),
) -> None:
    record = await db.scalar(
        select(Session).where(Session.id == session_id, Session.user_id == user.id)
    )
    if not record:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Session not found")
    record.revoked_at = datetime.now(UTC)
    await db.commit()
