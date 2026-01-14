# app/deps/auth.py
# Authentication dependencies(의존성) and utilities

from fastapi import Depends, HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from app.utils.jwt import decode_access_token

bearer = HTTPBearer(auto_error=False)

def get_current_email(
    cred: HTTPAuthorizationCredentials | None = Depends(bearer),
) -> str:
    if cred is None or not cred.credentials:
        raise HTTPException(status_code=401, detail="Missing token")

    payload = decode_access_token(cred.credentials)  # 보통 dict payload 리턴
    email = payload.get("sub") if isinstance(payload, dict) else None

    if not email:
        raise HTTPException(status_code=401, detail="Invalid token")

    return str(email).lower()
