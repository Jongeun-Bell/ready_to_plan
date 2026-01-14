# backend/app/routers/mandalarts.py
# DynamoDB Single-table
# pk: USER#{email}
# sk: MANDALART#{created_at}#{mandalart_id}

from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from typing import Any, Dict
import os, time, uuid

import boto3
from botocore.exceptions import ClientError
from boto3.dynamodb.conditions import Key

from app.deps.auth import get_current_email

router = APIRouter(prefix="/mandalarts", tags=["mandalarts"])

AWS_REGION = os.getenv("AWS_REGION", "ap-northeast-2")
APP_TABLE_NAME = os.getenv("APP_TABLE_NAME", "")

def now_s() -> int:
    return int(time.time())

def user_pk(email: str) -> str:
    return f"USER#{email.lower()}"

def mandalart_sk(created_at: int, mandalart_id: str) -> str:
    return f"MANDALART#{created_at}#{mandalart_id}"

def table():
    if not APP_TABLE_NAME:
        raise RuntimeError("APP_TABLE_NAME env var is missing.")
    ddb = boto3.resource("dynamodb", region_name=AWS_REGION)
    return ddb.Table(APP_TABLE_NAME)

class MandalartCreate(BaseModel):
    data: Dict[str, Any]  # 프론트 만다라트 JSON 통째로

class MandalartUpdate(BaseModel):
    data: Dict[str, Any]

@router.get("")
def list_mandalarts(email: str = Depends(get_current_email)):
    pk = user_pk(email)
    try:
        resp = table().query(
            KeyConditionExpression=Key("pk").eq(pk) & Key("sk").begins_with("MANDALART#"),
            ScanIndexForward=False,
        )
    except ClientError as e:
        print(f"[ERROR] Failed to query mandalarts: {e}")
        raise HTTPException(status_code=500, detail="Failed to read mandalarts")

    items = resp.get("Items", [])
    cleaned = [
        {
            "id": it.get("id"),
            "data": it.get("data"),
            "created_at": it.get("created_at"),
            "updated_at": it.get("updated_at"),
        }
        for it in items
    ]
    return {"who": email, "items": cleaned, "count": len(cleaned)}

@router.post("")
def create_mandalart(body: MandalartCreate, email: str = Depends(get_current_email)):
    mandalart_id = str(uuid.uuid4())
    ts = now_s()

    item = {
        "pk": user_pk(email),
        "sk": mandalart_sk(ts, mandalart_id),
        "id": mandalart_id,
        "data": body.data,
        "created_at": ts,
        "updated_at": ts,
    }

    try:
        table().put_item(
            Item=item,
            ConditionExpression="attribute_not_exists(pk) AND attribute_not_exists(sk)",
        )
    except ClientError as e:
        print(f"[ERROR] Failed to create mandalart: {e}")
        raise HTTPException(status_code=500, detail="Failed to create mandalart")

    return {"id": mandalart_id}

@router.put("/{mandalart_id}")
def update_mandalart(mandalart_id: str, body: MandalartUpdate, email: str = Depends(get_current_email)):
    pk = user_pk(email)
    ts = now_s()

    # find pk/sk by id
    try:
        q = table().query(
            KeyConditionExpression=Key("pk").eq(pk) & Key("sk").begins_with("MANDALART#"),
            ProjectionExpression="pk, sk, id",
        )
    except ClientError as e:
        print(f"[ERROR] Failed to query mandalart for update: {e}")
        raise HTTPException(status_code=500, detail="Failed to update mandalart")

    found = None
    for it in q.get("Items", []):
        if it.get("id") == mandalart_id:
            found = it
            break
    if not found:
        raise HTTPException(status_code=404, detail="Mandalart not found")

    try:
        table().update_item(
            Key={"pk": found["pk"], "sk": found["sk"]},
            UpdateExpression="SET #d = :d, #ua = :u",
            ExpressionAttributeNames={"#d": "data", "#ua": "updated_at"},
            ExpressionAttributeValues={":d": body.data, ":u": ts},
            ConditionExpression="attribute_exists(pk) AND attribute_exists(sk)",
        )
    except ClientError as e:
        print(f"[ERROR] Failed to update mandalart: {e}")
        raise HTTPException(status_code=500, detail="Failed to update mandalart")

    return {"ok": True, "updated_id": mandalart_id}

@router.delete("/{mandalart_id}")
def delete_mandalart(mandalart_id: str, email: str = Depends(get_current_email)):
    pk = user_pk(email)

    try:
        q = table().query(
            KeyConditionExpression=Key("pk").eq(pk) & Key("sk").begins_with("MANDALART#"),
            ProjectionExpression="pk, sk, id",
        )
    except ClientError as e:
        print(f"[ERROR] Failed to query mandalart for delete: {e}")
        raise HTTPException(status_code=500, detail="Failed to delete mandalart")

    found = None
    for it in q.get("Items", []):
        if it.get("id") == mandalart_id:
            found = it
            break
    if not found:
        raise HTTPException(status_code=404, detail="Mandalart not found")

    try:
        table().delete_item(
            Key={"pk": found["pk"], "sk": found["sk"]},
            ConditionExpression="attribute_exists(pk) AND attribute_exists(sk)",
        )
    except ClientError as e:
        print(f"[ERROR] Failed to delete mandalart: {e}")
        raise HTTPException(status_code=500, detail="Failed to delete mandalart")

    return {"ok": True, "deleted_id": mandalart_id}
