# app/deps/auth.py
# Authentication dependencies(의존성) and utilities

from fastapi import Depends, HTTPException
from fastapi.security import (
    HTTPBearer,
    HTTPAuthorizationCredentials,
)

from app.utils.jwt import decode_access_token
from app.utils.access import require_allowed_email
from app.routers.auth import table, user_pk


bearer = HTTPBearer(auto_error=False)


def get_current_email(
    cred: HTTPAuthorizationCredentials | None = Depends(bearer),
) -> str:

    if cred is None or not cred.credentials:
        raise HTTPException(
            status_code=401,
            detail="Missing token"
        )

    payload = decode_access_token(cred.credentials)

    email = payload.get("sub")

    if not email:
        raise HTTPException(
            status_code=401,
            detail="Invalid token"
        )

    email = require_allowed_email(str(email))

    profile = table().get_item(
        Key={
            "pk": user_pk(email),
            "sk": "PROFILE"
        },
        ConsistentRead=True
    ).get("Item")

    if not profile or profile.get("is_verified") is not True:
        raise HTTPException(
            status_code=401,
            detail="Account unavailable"
        )

    issued_at = payload.get("iat")
    created_at = profile.get("created_at")

    if (
        not isinstance(issued_at, int)
        or created_at is None
        or issued_at < int(created_at)
    ):
        raise HTTPException(
            status_code=401,
            detail="Please log in again"
        )

    return email
