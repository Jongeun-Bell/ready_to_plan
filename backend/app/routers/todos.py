# backend/app/routers/todos.py
# DynamoDB 버전 (Single-table)
# - pk: USER#{email}
# - sk: TODO#{created_at}#{todo_id}  -> ✅ 최신순 정렬 가능
# - attributes: id, text, status, created_at, updated_at

from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from typing import Optional, Dict
import os, time, uuid

import boto3
from botocore.exceptions import ClientError
from boto3.dynamodb.conditions import Key

from app.deps.auth import get_current_email

router = APIRouter(prefix="/todos", tags=["todos"])

# ===== 설정 =====
AWS_REGION = os.getenv("AWS_REGION", "ap-northeast-2")
APP_TABLE_NAME = os.getenv("APP_TABLE_NAME", "")


def now_s() -> int:
    return int(time.time())


def user_pk(email: str) -> str:
    return f"USER#{email.lower()}"


def todo_sk(created_at: int, todo_id: str) -> str:
    # ✅ 시간 기반 + uuid -> ScanIndexForward=False 시 최신순 보장
    return f"TODO#{created_at}#{todo_id}"


def table():
    if not APP_TABLE_NAME:
        raise RuntimeError("APP_TABLE_NAME env var is missing.")
    ddb = boto3.resource("dynamodb", region_name=AWS_REGION)
    return ddb.Table(APP_TABLE_NAME)


# ===== Request Schemas =====
class TodoCreate(BaseModel):
    text: str


class TodoUpdate(BaseModel):
    text: Optional[str] = None
    status: Optional[str] = None  # "todo" | "done"


# =========================
# GET /todos (토큰 필수)
# =========================
@router.get("")
def get_todos(email: str = Depends(get_current_email)):
    """사용자의 모든 todo 조회 (최신순)"""
    pk = user_pk(email)

    try:
        resp = table().query(
            KeyConditionExpression=Key("pk").eq(pk) & Key("sk").begins_with("TODO#"),
            ScanIndexForward=False,  # ✅ 최신순
        )
    except ClientError as e:
        print(f"[ERROR] Failed to query todos: {e}")
        raise HTTPException(status_code=500, detail="Failed to read todos")

    items = resp.get("Items", [])

    cleaned = [
        {
            "id": it.get("id"),
            "text": it.get("text"),
            "status": it.get("status"),
            "created_at": it.get("created_at"),
            "updated_at": it.get("updated_at"),
        }
        for it in items
    ]

    return {"who": email, "items": cleaned, "count": len(cleaned)}


# =========================
# POST /todos (토큰 필수)
# =========================
@router.post("")
def create_todo(body: TodoCreate, email: str = Depends(get_current_email)):
    """새 todo 생성"""
    text = (body.text or "").strip()
    if not text:
        raise HTTPException(status_code=400, detail="text is required")

    todo_id = str(uuid.uuid4())
    ts = now_s()

    item = {
        "pk": user_pk(email),
        "sk": todo_sk(ts, todo_id),
        "id": todo_id,
        "text": text,
        "status": "todo",
        "created_at": ts,
        "updated_at": ts,
    }

    try:
        # ✅ 덮어쓰기 방지 (안전)
        table().put_item(
            Item=item,
            ConditionExpression="attribute_not_exists(pk) AND attribute_not_exists(sk)",
        )
    except ClientError as e:
        code = e.response.get("Error", {}).get("Code", "")
        if code == "ConditionalCheckFailedException":
            raise HTTPException(status_code=409, detail="Todo already exists")
        print(f"[ERROR] Failed to create todo: {e}")
        raise HTTPException(status_code=500, detail="Failed to create todo")

    return {"id": todo_id, "text": item["text"], "status": item["status"]}


# =========================
# PUT /todos/{id} (토큰 필수)
# =========================
@router.put("/{todo_id}")
def update_todo(
    todo_id: str,
    body: TodoUpdate,
    email: str = Depends(get_current_email),
):
    """todo 수정 (text 또는 status)"""
    if body.text is None and body.status is None:
        raise HTTPException(status_code=400, detail="Nothing to update")

    if body.status is not None and body.status not in ("todo", "done"):
        raise HTTPException(status_code=400, detail="status must be 'todo' or 'done'")

    pk = user_pk(email)
    ts = now_s()

    # ✅ sk가 TODO#{created_at}#{id}라서 id만으로는 Key를 바로 못 잡음
    # -> 먼저 id로 해당 아이템(pk/sk)을 찾아서 update
    try:
        q = table().query(
            KeyConditionExpression=Key("pk").eq(pk) & Key("sk").begins_with("TODO#"),
            ProjectionExpression="pk, sk, id",
        )
    except ClientError as e:
        print(f"[ERROR] Failed to query todo for update: {e}")
        raise HTTPException(status_code=500, detail="Failed to update todo")

    found = None
    for it in q.get("Items", []):
        if it.get("id") == todo_id:
            found = it
            break

    if not found:
        raise HTTPException(status_code=404, detail="Todo not found")

    key = {"pk": found["pk"], "sk": found["sk"]}

    # ✅ DynamoDB reserved keyword(status) 대응: ExpressionAttributeNames 사용
    sets = []
    values: Dict[str, object] = {":u": ts}
    names: Dict[str, str] = {}

    if body.text is not None:
        sets.append("#text = :t")
        values[":t"] = (body.text or "").strip()
        names["#text"] = "text"

    if body.status is not None:
        sets.append("#st = :s")     # ✅ status 예약어 -> #st로 우회
        values[":s"] = body.status
        names["#st"] = "status"

    sets.append("#ua = :u")
    names["#ua"] = "updated_at"

    try:
        resp = table().update_item(
            Key=key,
            UpdateExpression="SET " + ", ".join(sets),
            ExpressionAttributeValues=values,
            ExpressionAttributeNames=names,  # ✅ 추가
            ConditionExpression="attribute_exists(pk) AND attribute_exists(sk)",
            ReturnValues="ALL_NEW",
        )
    except ClientError as e:
        code = e.response.get("Error", {}).get("Code", "")
        if code == "ConditionalCheckFailedException":
            raise HTTPException(status_code=404, detail="Todo not found")
        print(f"[ERROR] Failed to update todo: {e}")
        raise HTTPException(status_code=500, detail="Failed to update todo")

    it = resp.get("Attributes", {})
    return {"id": it.get("id"), "text": it.get("text"), "status": it.get("status")}


# =========================
# DELETE /todos/{id} (토큰 필수)
# =========================
@router.delete("/{todo_id}")
def delete_todo(todo_id: str, email: str = Depends(get_current_email)):
    """todo 삭제"""
    pk = user_pk(email)

    # update와 동일하게 id로 pk/sk 찾고 delete
    try:
        q = table().query(
            KeyConditionExpression=Key("pk").eq(pk) & Key("sk").begins_with("TODO#"),
            ProjectionExpression="pk, sk, id",
        )
    except ClientError as e:
        print(f"[ERROR] Failed to query todo for delete: {e}")
        raise HTTPException(status_code=500, detail="Failed to delete todo")

    found = None
    for it in q.get("Items", []):
        if it.get("id") == todo_id:
            found = it
            break

    if not found:
        raise HTTPException(status_code=404, detail="Todo not found")

    key = {"pk": found["pk"], "sk": found["sk"]}

    try:
        table().delete_item(
            Key=key,
            ConditionExpression="attribute_exists(pk) AND attribute_exists(sk)",
        )
    except ClientError as e:
        code = e.response.get("Error", {}).get("Code", "")
        if code == "ConditionalCheckFailedException":
            raise HTTPException(status_code=404, detail="Todo not found")
        print(f"[ERROR] Failed to delete todo: {e}")
        raise HTTPException(status_code=500, detail="Failed to delete todo")

    return {"ok": True, "deleted_id": todo_id}
