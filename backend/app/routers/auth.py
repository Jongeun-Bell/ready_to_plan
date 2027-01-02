# backend/app/routers/auth.py
# 회원가입/로그인/이메일 인증 흐름 API 담당
# DynamoDB에 PROFILE/VERIFY 아이템 저장 & 조회
# 비밀번호 해시 처리(pbkdf2_sha256)
# 로그인 성공 시 JWT 발급(추가할 부분)

from app.utils.access import require_allowed_email
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, EmailStr

import os
import time
import secrets
import hashlib
import hmac

import boto3
from boto3.dynamodb.types import TypeSerializer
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

MAX_VERIFY_ATTEMPTS = 5
RESEND_COOLDOWN_SECONDS = 60

VERIFY_SECRET = os.environ["VERIFY_SECRET"]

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
    return f"{secrets.randbelow(10 ** CODE_DIGITS):0{CODE_DIGITS}d}"

# def gen_code() -> str:
#     # 6자리 숫자 (000000~999999 가능)
#     return f"{random.randint(0, 999999):06d}"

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
    email = require_allowed_email(body.email)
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
        "attempts": 0,
    }

    # 4) 저장 (조건부 Put: 중복 방지)

    # 4) 저장 (DynamoDB Transaction)
    serializer = TypeSerializer()
    ddb = boto3.client("dynamodb", region_name=AWS_REGION)

    try:
        ddb.transact_write_items(
            TransactItems=[
                {
                    "Put": {
                        "TableName": APP_TABLE_NAME,
                        "Item": {
                            k: serializer.serialize(v)
                            for k, v in profile.items()
                        },
                        "ConditionExpression": (
                            "attribute_not_exists(pk)"
                        ),
                    }
                },
                {
                    "Put": {
                        "TableName": APP_TABLE_NAME,
                        "Item": {
                            k: serializer.serialize(v)
                            for k, v in verify.items()
                        },
                    }
                },
            ]
        )
    except ClientError as e:
        if e.response["Error"]["Code"] == "TransactionCanceledException":
            reasons = e.response.get("CancellationReasons", [])

            if any(
                r.get("Code") == "ConditionalCheckFailed"
                for r in reasons
            ):
                raise HTTPException(
                    409,
                    "An account with this email already exists."
                )

        raise HTTPException(500, "Failed to sign up.")

    send_verification_email(email, code)

    return {"ok": True, "message": "Signup successful. Please verify your email."}

@router.post("/resend-code")
def resend_code(body: ResendBody):
    email = require_allowed_email(body.email)
    pk = user_pk(email)
    ts = now_s()

    db = table()

    prof = db.get_item(
        Key={"pk": pk, "sk": "PROFILE"},
        ConsistentRead=True
    ).get("Item")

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
        "attempts": 0,
    }

    try:
        db.put_item(
            Item=verify,
            ConditionExpression=(
                "attribute_not_exists(pk) OR updated_at <= :cutoff"
            ),
            ExpressionAttributeValues={
                ":cutoff": ts - RESEND_COOLDOWN_SECONDS
            },
        )
    except ClientError as e:
        if e.response["Error"]["Code"] == "ConditionalCheckFailedException":
            raise HTTPException(
                429,
                "Please wait 60 seconds before requesting another code."
            )
        raise

    send_verification_email(email, code)

    return {
        "ok": True,
        "message": "Verification code resent."
    }

@router.post("/verify-code")
def verify_code(body: VerifyBody):
    email = require_allowed_email(body.email)
    code = (body.code or "").strip()

    if not code.isdigit() or len(code) != 6:
        raise HTTPException(400, "Invalid code format.")

    pk = user_pk(email)
    ts = now_s()

    v = table().get_item(
        Key={"pk": pk, "sk": "VERIFY"},
        ConsistentRead=True
        ).get("Item")
    if not v:
        raise HTTPException(400, "No verification code found. Please resend code.")

    # 인증번호 만료 여부 확인
    if int(v.get("expires_at", 0)) <= ts:
        raise HTTPException(400, "Code expired. Please resend code.")

    # 인증번호 입력 횟수 제한
    try:
        table().update_item(
            Key={"pk": pk, "sk": "VERIFY"},
            UpdateExpression="ADD #attempts :one",
            ConditionExpression=(
                "attribute_exists(pk) "
                "AND code_hash = :hash "
                "AND updated_at = :updated "
                "AND expires_at > :now "
                "AND (attribute_not_exists(#attempts) "
                "OR #attempts < :max)"
            ),
            ExpressionAttributeNames={
                "#attempts": "attempts"
            },
            ExpressionAttributeValues={
                ":one": 1,
                ":max": MAX_VERIFY_ATTEMPTS,
                ":hash": v["code_hash"],
                ":updated": v["updated_at"],
                ":now": ts
            }
        )
    except ClientError as e:
        if e.response["Error"]["Code"] == "ConditionalCheckFailedException":
            raise HTTPException(
                429,
                "Too many attempts or code expired. Please resend code."
            )
        raise

    # 인증번호 일치 여부 확인
    if not hmac.compare_digest(
        v.get("code_hash", ""),
        code_hash(email, code)
    ):
        raise HTTPException(400, "Incorrect code.")


    # 인증 처리: DynamoDB Transaction
    ddb = boto3.client("dynamodb", region_name=AWS_REGION)
    verified_at = now_s()

    try:
        ddb.transact_write_items(
            TransactItems=[
                {
                    "Update": {
                        "TableName": APP_TABLE_NAME,
                        "Key": {
                            "pk": {"S": pk},
                            "sk": {"S": "PROFILE"},
                        },
                        "UpdateExpression": (
                            "SET is_verified = :t, updated_at = :u"
                        ),
                        "ConditionExpression": (
                            "attribute_exists(pk) AND is_verified = :f"
                        ),
                        "ExpressionAttributeValues": {
                            ":t": {"BOOL": True},
                            ":f": {"BOOL": False},
                            ":u": {"N": str(verified_at)},
                        },
                    }
                },
                {
                    "Delete": {
                        "TableName": APP_TABLE_NAME,
                        "Key": {
                            "pk": {"S": pk},
                            "sk": {"S": "VERIFY"},
                        },
                        "ConditionExpression": (
                            "code_hash = :hash "
                            "AND updated_at = :updated "
                            "AND expires_at > :now"
                        ),
                        "ExpressionAttributeValues": {
                            ":hash": {"S": v["code_hash"]},
                            ":updated": {
                                "N": str(v["updated_at"])
                            },
                            ":now": {"N": str(verified_at)},
                        },
                    }
                },
            ]
        )
    except ClientError as e:
        if e.response["Error"]["Code"] == "TransactionCanceledException":
            reasons = e.response.get("CancellationReasons", [])

            if any(
                r.get("Code") == "ConditionalCheckFailed"
                for r in reasons
            ):
                raise HTTPException(
                    409,
                    "Verification state changed. Please try again."
                )
        raise

    prof = table().get_item(
        Key={"pk": pk, "sk": "PROFILE"},
        ConsistentRead=True
    ).get("Item")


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
    email = require_allowed_email(body.email)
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
