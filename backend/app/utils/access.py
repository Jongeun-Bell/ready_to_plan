
import os

from fastapi import HTTPException


ALLOWED_EMAILS = {
    email.strip().lower()
    for email in os.getenv("ALLOWED_EMAILS", "").split(",")
    if email.strip()
}

if not ALLOWED_EMAILS:
    raise RuntimeError("ALLOWED_EMAILS must be configured.")


def require_allowed_email(email: str) -> str:
    normalized_email = email.strip().lower()

    if normalized_email not in ALLOWED_EMAILS:
        raise HTTPException(
            status_code=403,
            detail="This email is not authorized."
        )

    return normalized_email
