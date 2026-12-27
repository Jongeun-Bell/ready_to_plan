# backend/app/utils/jwt.py

import os
from datetime import datetime, timedelta, timezone

from jose import jwt, JWTError
from fastapi import HTTPException


# ===== JWT 설정 =====

SECRET = os.environ["JWT_SECRET"]
ALG = "HS256"
EXPIRES_MIN = int(os.getenv("JWT_EXPIRES_MIN", "240"))

if len(SECRET.encode("utf-8")) < 32:
    raise RuntimeError("JWT_SECRET must be at least 32 bytes.")


# ===== JWT 토큰 발급 =====

def create_access_token(sub: str) -> str:
    now = datetime.now(timezone.utc)

    payload = {
        "sub": sub,
        "iat": int(now.timestamp()),
        "exp": int(
            (now + timedelta(minutes=EXPIRES_MIN)).timestamp()
        ),
    }

    return jwt.encode(payload, SECRET, algorithm=ALG)


# ===== JWT 토큰 검증 =====

def decode_access_token(token: str) -> dict:
    try:
        payload = jwt.decode(
            token,
            SECRET,
            algorithms=[ALG],
            options={
                "require_exp": True,
                "require_sub": True,
            },
        )

        if not payload.get("sub"):
            raise JWTError("Missing subject")

        return payload

    except JWTError:
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired token.",
            headers={"WWW-Authenticate": "Bearer"},
        )
