from fastapi import APIRouter

from app.api.v1.admin import content, packages, sales, system

router = APIRouter(prefix="/admin", tags=["admin"])
router.include_router(system.router)
router.include_router(packages.router)
router.include_router(sales.router)
router.include_router(content.router)
