# ready_to_plan/backend/app/main.py
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parents[1]   # backend/
load_dotenv(dotenv_path=BASE_DIR / ".env")       # backend/.env

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.routers.auth import router as auth_router
from app.routers.todos import router as todos_router
from app.routers.mandalarts import router as mandalarts_router

from fastapi.responses import Response
from fastapi import Request

app = FastAPI()

# Routers
app.include_router(auth_router)
app.include_router(todos_router)
app.include_router(mandalarts_router)

# CORS (React)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://readytoplan.cloud",
        "http://www.readytoplan.cloud",
        "https://readytoplan.cloud",
        "https://www.readytoplan.cloud",

        # 개발용(local)
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/")
def root():
    return {"ok": True}

@app.options("/{path:path}")
def preflight_handler(path: str, request: Request):
    return Response(status_code=200)