from fastapi import FastAPI
from sqlalchemy import select

from app.config import get_settings
from app.db import SessionLocal
from app.models import User
from app.routers.auth import router as auth_router
from app.security import hash_password

settings = get_settings()

app = FastAPI(title="Auth Service", version="1.0.0")
app.include_router(auth_router)


@app.on_event("startup")
def seed_admin() -> None:
    with SessionLocal() as db:
        existing = db.scalar(select(User).where(User.username == settings.admin_username))
        if existing:
            return

        admin = User(username=settings.admin_username, password_hash=hash_password(settings.admin_password))
        db.add(admin)
        db.commit()


@app.get("/health", tags=["health"])
def health() -> dict:
    return {"status": "ok", "service": settings.app_name}
