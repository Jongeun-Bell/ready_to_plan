# backend/app/utils/jwt.py

import os
from datetime import datetime, timedelta, timezone
from jose import jwt, JWTError
from fastapi import HTTPException

SECRET = os.getenv("JWT_SECRET", "dev-secret")
ALG = os.getenv("JWT_ALG", "HS256")
EXPIRES_MIN = int(os.getenv("JWT_EXPIRES_MIN", "240"))

def create_access_token(sub: str) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": sub,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=EXPIRES_MIN)).timestamp()),
    }
    token = jwt.encode(payload, SECRET, algorithm=ALG)
    print(f"[TOKEN CREATED] email={sub}, token={token[:50]}...")  # ✅ 디버그
    return token

def decode_access_token(token: str) -> dict:
    """
    토큰을 디코딩하여 payload(dict)를 반환합니다.
    토큰이 invalid하면 HTTPException을 raise합니다.
    """
    print(f"[TOKEN DECODE] token={token[:50]}...")  # ✅ 디버그
    print(f"[TOKEN DECODE] SECRET={SECRET}, ALG={ALG}")  # ✅ 디버그
    
    try:
        payload = jwt.decode(token, SECRET, algorithms=[ALG])
        print(f"[TOKEN DECODE SUCCESS] payload={payload}")  # ✅ 디버그
        
        if not payload.get("sub"):
            print("[TOKEN DECODE] No 'sub' in payload")  # ✅ 디버그
            raise HTTPException(status_code=401, detail="Invalid token")
        
        return payload
    except JWTError as e:
        print(f"[TOKEN DECODE ERROR] JWTError: {str(e)}")  # ✅ 디버그
        raise HTTPException(status_code=401, detail="Invalid or expired token")