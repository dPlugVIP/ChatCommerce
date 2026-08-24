import smtplib
from email.message import EmailMessage

from app.core.config import Settings


def send_password_reset_email(recipient: str, token: str, settings: Settings) -> None:
    if not settings.smtp_host or not settings.smtp_from_email:
        raise RuntimeError("Password recovery email is not configured")

    reset_url = f"{settings.frontend_url.rstrip('/')}/reset-password?token={token}"
    message = EmailMessage()
    message["Subject"] = "Reset your ChatCommerce password"
    message["From"] = settings.smtp_from_email
    message["To"] = recipient
    message.set_content(
        "A password reset was requested for your account.\n\n"
        f"Reset it here: {reset_url}\n\n"
        f"This link expires in {settings.password_reset_ttl_minutes} minutes. "
        "If you did not request this, ignore this email."
    )

    with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=15) as smtp:
        if settings.smtp_use_tls:
            smtp.starttls()
        if settings.smtp_username and settings.smtp_password:
            smtp.login(settings.smtp_username, settings.smtp_password)
        smtp.send_message(message)
