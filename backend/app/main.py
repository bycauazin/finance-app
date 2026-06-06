from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.config.settings import settings
from app.routes import router

app = FastAPI(
    title="Finance App",
    version="1.0.0",
    docs_url="/docs" if settings.APP_ENV == "development" else None,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

from app.middlewares.error_handler import error_handler_middleware


app.middleware("http")(error_handler_middleware)

app.include_router(router, prefix="/api")

@app.get("/health")
def health_check():
    return {"status": "ok"}