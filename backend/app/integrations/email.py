import html

import resend

from app.core.config import Settings


def send_password_reset_email(recipient: str, token: str, settings: Settings) -> None:
    if not settings.resend_api_key or not settings.email_from:
        raise RuntimeError("Resend email delivery is not configured")

    reset_url = f"{settings.frontend_url.rstrip('/')}/reset-password?token={token}"
    safe_reset_url = html.escape(reset_url, quote=True)
    resend.api_key = settings.resend_api_key
    resend.Emails.send(
        {
            "from": settings.email_from,
            "to": [recipient],
            "subject": "Reset your ChatCommerce password",
            "text": (
                "A password reset was requested for your account.\n\n"
                f"Reset it here: {reset_url}\n\n"
                f"This link expires in {settings.password_reset_ttl_minutes} minutes. "
                "If you did not request this, ignore this email."
            ),
            "html": (
                "<p>A password reset was requested for your account.</p>"
                f'<p><a href="{safe_reset_url}">Reset your password</a></p>'
                f"<p>This link expires in {settings.password_reset_ttl_minutes} minutes.</p>"
                "<p>If you did not request this, you can ignore this email.</p>"
            ),
        }
    )
