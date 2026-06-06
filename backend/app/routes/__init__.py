from fastapi import APIRouter

router = APIRouter()

# aqui vamos importando as rotas conforme as fases
# from app.routes.auth import router as auth_router
# router.include_router(auth_router, prefix="/auth", tags=["auth"])