# The API: FastAPI under uvicorn, installed from uv.lock (roadmap L3).
# Build from the repository root: docker compose -f deploy/compose.yml build
FROM python:3.12-slim

COPY --from=ghcr.io/astral-sh/uv:0.11.28 /uv /bin/uv

ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_PYTHON_DOWNLOADS=never \
    UV_PROJECT_ENVIRONMENT=/app/.venv \
    PATH="/app/.venv/bin:$PATH" \
    PYTHONUNBUFFERED=1

WORKDIR /app

# Dependencies first, so a code change doesn't reinstall them. uv's download
# cache stays in a build cache, out of the image.
COPY pyproject.toml uv.lock README.md ./
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --locked --no-install-project

COPY src ./src
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --locked --no-editable

RUN useradd --create-home --uid 10001 bg3sim
USER bg3sim

EXPOSE 8000
# One uvicorn process: the rate limiter, the simulation slots and the result
# cache live in it (L1, L2). Parallelism comes from the sweep pool
# (BG3SIM_WORKERS). Client addresses come from BG3SIM_TRUSTED_PROXIES, not
# uvicorn's own proxy handling.
CMD ["uvicorn", "bg3sim.api.app:app", "--host", "0.0.0.0", "--port", "8000", "--no-proxy-headers"]
