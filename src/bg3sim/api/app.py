from fastapi import FastAPI

from bg3sim.api.routers.health import router as health_router
from bg3sim.api.routers.simulation import router as simulation_router


def create_app() -> FastAPI:
    app = FastAPI(title='BG3 Simulator API', version='0.1.0')
    app.include_router(health_router)
    app.include_router(simulation_router)
    return app


app = create_app()
