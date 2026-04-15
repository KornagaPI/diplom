from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.proxy import close_http_client
from app.proxy import proxy_request

settings = get_settings()

app = FastAPI(title="API Gateway", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_origin, "http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("shutdown")
async def shutdown() -> None:
    await close_http_client()


@app.post("/auth/login", tags=["auth"])
async def login(request: Request):
    return await proxy_request(request, settings.auth_service_url, "/auth/login")


@app.get("/auth/me", tags=["auth"])
async def me(request: Request):
    return await proxy_request(request, settings.auth_service_url, "/auth/me")


@app.get("/surveys", tags=["surveys"])
async def list_surveys(request: Request):
    return await proxy_request(request, settings.survey_service_url, "/surveys")


@app.post("/surveys", tags=["surveys"])
async def create_survey(request: Request):
    return await proxy_request(request, settings.survey_service_url, "/surveys")


@app.get("/surveys/{survey_id}", tags=["surveys"])
async def get_survey(request: Request, survey_id: str):
    return await proxy_request(request, settings.survey_service_url, f"/surveys/{survey_id}")


@app.put("/surveys/{survey_id}", tags=["surveys"])
async def update_survey(request: Request, survey_id: str):
    return await proxy_request(request, settings.survey_service_url, f"/surveys/{survey_id}")


@app.delete("/surveys/{survey_id}", tags=["surveys"])
async def delete_survey(request: Request, survey_id: str):
    return await proxy_request(request, settings.survey_service_url, f"/surveys/{survey_id}")


@app.get("/analytics/{survey_id}", tags=["analytics"])
async def get_analytics(request: Request, survey_id: str):
    return await proxy_request(request, settings.analytics_service_url, f"/analytics/{survey_id}")


@app.post("/bot/webhook", tags=["bot"])
async def bot_webhook(request: Request):
    return await proxy_request(request, settings.bot_service_url, "/webhook/telegram")


@app.get("/health", tags=["health"])
async def health() -> dict:
    return {"status": "ok", "service": settings.app_name}
