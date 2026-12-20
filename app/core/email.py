import asyncio
import hashlib
import hmac
import html
import logging
import secrets
import smtplib
from email.message import EmailMessage

import httpx
from fastapi import HTTPException, status

from app.core.config import get_settings

logger = logging.getLogger(__name__)


class EmailQuotaExceededError(Exception):
    """Raised when the email provider's daily/credit quota is exhausted."""


_QUOTA_KEYWORDS = (
    "credit",
    "quota",
    "limit",
    "exhausted",
    "exceeded",
    "rate_limit",
    "too many requests",
    "not_enough_credits",
)


def _is_brevo_quota_error(status_code: int, body_text: str) -> bool:
    if status_code in (402, 429):
        return True
    if status_code in (400, 403):
        lowered = (body_text or "").lower()
        return any(keyword in lowered for keyword in _QUOTA_KEYWORDS)
    return False

# Common disposable / throwaway email domains rejected on new signups.
DISPOSABLE_EMAIL_DOMAINS = {
    "10minutemail.com",
    "10minutemail.net",
    "dispostable.com",
    "fakeinbox.com",
    "guerrillamail.com",
    "guerrillamail.net",
    "getnada.com",
    "maildrop.cc",
    "mailinator.com",
    "sharklasers.com",
    "temp-mail.org",
    "tempmail.com",
    "tempmail.net",
    "throwawaymail.com",
    "trashmail.com",
    "yopmail.com",
    "yopmail.fr",
    "yopmail.net",
}


def is_disposable_email(email: str) -> bool:
    parts = email.strip().lower().rsplit("@", 1)
    if len(parts) != 2:
        return False
    return parts[1] in DISPOSABLE_EMAIL_DOMAINS


def generate_otp() -> str:
    """Generate a cryptographically random 6-digit OTP code."""
    return f"{secrets.randbelow(900000) + 100000}"


def hash_otp(email: str, otp: str) -> str:
    """Hash an OTP bound to the email address using the app secret key."""
    settings = get_settings()
    payload = f"{email.strip().lower()}:{otp.strip()}".encode("utf-8")
    key = settings.jwt_secret_key.encode("utf-8")
    return hmac.new(key, payload, hashlib.sha256).hexdigest()


def verify_otp_hash(email: str, otp: str, expected_hash: str) -> bool:
    candidate = hash_otp(email, otp)
    return hmac.compare_digest(candidate, expected_hash or "")


def _build_email_html(otp: str, expire_minutes: int, recipient_name: str) -> str:
    safe_name = html.escape(recipient_name)
    return f"""
    <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; border: 1px solid #e5dcf9; border-radius: 14px; background: #faf8ff;">
      <h2 style="color: #5b32b4; margin: 0 0 8px;">Campus Hub Email Verification</h2>
      <p style="color: #3f3159; font-size: 14px; margin: 0 0 16px;">
        Hi {safe_name}, use the 6-digit verification code below to verify your email address:
      </p>
      <div style="background: #ffffff; border: 1px solid #d9cdf7; border-radius: 10px; padding: 16px; text-align: center; margin-bottom: 16px;">
        <span style="font-size: 32px; font-weight: 800; letter-spacing: 8px; color: #28134b;">{otp}</span>
      </div>
      <p style="color: #6b5e82; font-size: 12px; margin: 0;">
        This code expires in {expire_minutes} minutes. If you did not request this signup, you can safely ignore this email.
      </p>
    </div>
    """


def _send_via_smtp_sync(
    *,
    host: str,
    port: int,
    username: str,
    password: str,
    from_email: str,
    to_email: str,
    subject: str,
    text_body: str,
    html_body: str,
) -> None:
    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = f"Campus Hub <{from_email}>"
    msg["To"] = to_email
    msg.set_content(text_body)
    msg.add_alternative(html_body, subtype="html")

    with smtplib.SMTP(host, port, timeout=15) as server:
        server.starttls()
        server.login(username, password)
        server.send_message(msg)


async def send_otp_email(
    *,
    to_email: str,
    otp: str,
    recipient_name: str,
    expire_minutes: int,
) -> str:
    """Send a verification OTP using Brevo API, Gmail SMTP, or dev console fallback.

    Returns the delivery method used: 'brevo', 'smtp', or 'dev_console'.
    """
    settings = get_settings()
    subject = f"{otp} is your Campus Hub verification code"
    text_body = (
        f"Hi {recipient_name},\n\n"
        f"Your Campus Hub verification code is: {otp}\n"
        f"This code expires in {expire_minutes} minutes.\n"
    )
    html_body = _build_email_html(otp, expire_minutes, recipient_name)

    # 1. Brevo HTTPS API (preferred on Render / cloud platforms that block SMTP ports)
    if settings.brevo_api_key.strip() and settings.brevo_sender_email.strip():
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.post(
                    "https://api.brevo.com/v3/smtp/email",
                    headers={
                        "api-key": settings.brevo_api_key.strip(),
                        "Content-Type": "application/json",
                        "accept": "application/json",
                    },
                    json={
                        "sender": {
                            "name": settings.brevo_sender_name.strip() or "Campus Hub",
                            "email": settings.brevo_sender_email.strip(),
                        },
                        "to": [{"email": to_email, "name": recipient_name}],
                        "subject": subject,
                        "htmlContent": html_body,
                        "textContent": text_body,
                    },
                )
            if resp.status_code >= 400:
                if _is_brevo_quota_error(resp.status_code, resp.text):
                    logger.warning(
                        "Brevo OTP quota/limit reached (%s): %s",
                        resp.status_code,
                        resp.text,
                    )
                    raise EmailQuotaExceededError(
                        "Brevo email sending limit has been reached."
                    )
                logger.error("Brevo OTP send failed (%s): %s", resp.status_code, resp.text)
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail="Could not send verification email right now. Please try again shortly.",
                )
            return "brevo"
        except httpx.HTTPError as exc:
            logger.error("Brevo HTTP error while sending OTP: %s", exc)
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Could not send verification email right now. Please try again shortly.",
            ) from exc

    # 2. Gmail SMTP (great for localhost / standard servers with App Password)
    if settings.smtp_username.strip() and settings.smtp_password.strip():
        from_email = settings.smtp_from_email.strip() or settings.smtp_username.strip()
        try:
            await asyncio.to_thread(
                _send_via_smtp_sync,
                host=settings.smtp_host.strip() or "smtp.gmail.com",
                port=int(settings.smtp_port or 587),
                username=settings.smtp_username.strip(),
                password=settings.smtp_password.strip(),
                from_email=from_email,
                to_email=to_email,
                subject=subject,
                text_body=text_body,
                html_body=html_body,
            )
            return "smtp"
        except Exception as exc:
            logger.error("SMTP OTP send failed: %s", exc)
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Could not send verification email via SMTP. Check Gmail App Password settings.",
            ) from exc

    # 3. Safe local development fallback when no email credentials are configured yet
    if settings.debug:
        logger.warning(
            "[DEV OTP] Email service not configured. Verification code for %s is: %s (expires in %s min)",
            to_email,
            otp,
            expire_minutes,
        )
        return "dev_console"

    raise HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="Email verification service is not configured on the server.",
    )
