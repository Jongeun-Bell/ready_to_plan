# backend/app/schemas.py
from pydantic import BaseModel, Field
from typing import Literal, List

Status = Literal["todo", "done"]

class TodoItem(BaseModel):
  id: str
  text: str
  status: Status = "todo"

class TodoCreate(BaseModel):
  text: str = Field(min_length=1, max_length=200)

class TodoUpdate(BaseModel):
  text: str | None = Field(default=None, min_length=1, max_length=200)
  status: Status | None = None

class TodoListResponse(BaseModel):
  items: List[TodoItem]
  count: int
