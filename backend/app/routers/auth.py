# backend/app/routers/auth.py
# 회원가입/로그인/이메일 인증 흐름 API 담당
# DynamoDB에 PROFILE/VERIFY 아이템 저장 & 조회
# 비밀번호 해시 처리(pbkdf2_sha256)
# 로그인 성공 시 JWT 발급(추가할 부분)


from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, EmailStr
import os, time, random, hashlib

import boto3
from botocore.exceptions import ClientError
from passlib.context import CryptContext

from app.utils.jwt import create_access_token
from app.utils.email_ses import send_verification_email

router = APIRouter(prefix="/auth", tags=["auth"])

# ===== 설정 =====
AWS_REGION = os.getenv("AWS_REGION", "ap-northeast-2")
APP_TABLE_NAME = os.getenv("APP_TABLE_NAME", "")  # 테이블 만들면 여기에 넣기
CODE_EXPIRE_SECONDS = 5 * 60  # ✅ 5분
CODE_DIGITS = 6

# 코드 해시용 서버 시크릿(아무 문자열이라도)
VERIFY_SECRET = os.getenv("VERIFY_SECRET", "dev-secret-change-me")

from passlib.context import CryptContext

pwd_ctx = CryptContext(
    schemes=["pbkdf2_sha256"],
    deprecated="auto",
)

def now_s() -> int:
    return int(time.time())

def user_pk(email: str) -> str:
    return f"USER#{email.lower()}"

def code_hash(email: str, code: str) -> str:
    # 코드 원문 저장 대신 해시 저장(포폴에도 좋음)
    raw = f"{email.lower()}|{code}|{VERIFY_SECRET}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()

def gen_code() -> str:
    # 6자리 숫자 (000000~999999 가능)
    return f"{random.randint(0, 999999):06d}"

def table():
    if not APP_TABLE_NAME:
        raise RuntimeError("APP_TABLE_NAME env var is missing. Create table and set it.")
    ddb = boto3.resource("dynamodb", region_name=AWS_REGION)
    return ddb.Table(APP_TABLE_NAME)

# ===== 요청 바디 =====
class SignUpBody(BaseModel):
    name: str
    email: EmailStr
    password: str

class VerifyBody(BaseModel):
    email: EmailStr
    code: str  # 6 digits

class ResendBody(BaseModel):
    email: EmailStr

class LoginBody(BaseModel):
    email: EmailStr
    password: str

@router.post("/signup")
def signup(body: SignUpBody):
    email = body.email.lower().strip()
    name = body.name.strip()

    # ✅ 여기: 비밀번호 길이 검사 (해시 전에!)
    if len(body.password.encode("utf-8")) > 72:
        raise HTTPException(
            status_code=400,
            detail="Password is too long (max 72 bytes)."
        )
    
    pk = user_pk(email)
    ts = now_s()

    # 1) 유저 존재 확인
    existing = table().get_item(Key={"pk": pk, "sk": "PROFILE"}).get("Item")
    if existing:
        raise HTTPException(409, "An account with this email already exists.")

    # 2) 유저 생성(미인증)
    pw_hash = pwd_ctx.hash(body.password)

    profile = {
        "pk": pk,
        "sk": "PROFILE",
        "email": email,
        "name": name,
        "password_hash": pw_hash,
        "is_verified": False,
        "created_at": ts,
        "updated_at": ts,
    }

    # 3) 인증 코드 생성/저장 (VERIFY 아이템)
    code = gen_code()
    verify = {
        "pk": pk,
        "sk": "VERIFY",
        "code_hash": code_hash(email, code),
        "expires_at": ts + CODE_EXPIRE_SECONDS,
        "updated_at": ts,
    }

    # 4) 저장 (조건부 Put: 중복 방지)
    try:
        # 프로필 put (중복 방지)
        table().put_item(
            Item=profile,
            ConditionExpression="attribute_not_exists(pk)"
        )
        # verify는 그냥 put (재가입은 막혀 있으니 안전)
        table().put_item(Item=verify)
    except ClientError as e:
        raise HTTPException(500, "Failed to sign up.")

    # ✅ 지금은 메일 대신 콘솔에 출력 (나중에 SES/Gmail로 교체)
    # print(f"[VERIFY CODE] email={email} code={code} (expires 5m)")
    send_verification_email(email, code)

    return {"ok": True, "message": "Signup successful. Please verify your email."}

@router.post("/resend-code")
def resend_code(body: ResendBody):
    email = body.email.lower().strip()
    pk = user_pk(email)
    ts = now_s()

    prof = table().get_item(Key={"pk": pk, "sk": "PROFILE"}).get("Item")
    if not prof:
        raise HTTPException(404, "User not found.")
    if prof.get("is_verified") is True:
        raise HTTPException(400, "Email already verified.")

    code = gen_code()
    verify = {
        "pk": pk,
        "sk": "VERIFY",
        "code_hash": code_hash(email, code),
        "expires_at": ts + CODE_EXPIRE_SECONDS,
        "updated_at": ts,
    }

    table().put_item(Item=verify)  # ✅ 덮어쓰기(재전송)

    print(f"[VERIFY CODE] email={email} code={code} (resend, expires 5m)")
    return {"ok": True, "message": "Verification code resent."}

@router.post("/verify-code")
def verify_code(body: VerifyBody):
    email = body.email.lower().strip()
    code = (body.code or "").strip()

    if not code.isdigit() or len(code) != 6:
        raise HTTPException(400, "Invalid code format.")

    pk = user_pk(email)
    ts = now_s()

    v = table().get_item(Key={"pk": pk, "sk": "VERIFY"}).get("Item")
    if not v:
        raise HTTPException(400, "No verification code found. Please resend code.")

    if int(v.get("expires_at", 0)) < ts:
        raise HTTPException(400, "Code expired. Please resend code.")

    if v.get("code_hash") != code_hash(email, code):
        raise HTTPException(400, "Incorrect code.")

    # ✅ 인증 처리: PROFILE 업데이트 + VERIFY 삭제
    table().update_item(
        Key={"pk": pk, "sk": "PROFILE"},
        UpdateExpression="SET is_verified=:t, updated_at=:u",
        ExpressionAttributeValues={":t": True, ":u": ts},
    )
    table().delete_item(Key={"pk": pk, "sk": "VERIFY"})

    prof = table().get_item(Key={"pk": pk, "sk": "PROFILE"}).get("Item")
    
    # 인증 성공 시 토큰 발급
    token = create_access_token(sub=email)

    return {
        "ok": True,
        "access_token": token,
        "token_type": "bearer",
        "user": {"name": prof.get("name", "You"), "email": prof.get("email", email)},
    }


@router.post("/login")
def login(body: LoginBody):
    email = body.email.lower().strip()
    pk = user_pk(email)

    prof = table().get_item(Key={"pk": pk, "sk": "PROFILE"}).get("Item")
    if not prof:
        raise HTTPException(401, "Invalid email or password.")

    if prof.get("is_verified") is not True:
        raise HTTPException(403, "Email not verified. Please verify first.")

    pw_hash = prof.get("password_hash", "")
    if not pwd_ctx.verify(body.password, pw_hash):
        raise HTTPException(401, "Invalid email or password.")

    # ✅ 로그인 성공 → JWT 발급
    token = create_access_token(sub=email)

    return {
        "ok": True,
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "name": prof.get("name", "You"),
            "email": prof.get("email", email),
        },
    }
