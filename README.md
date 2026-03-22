# BG3 Simulator

BG3 Simulator is a Python-first combat simulation engine with a lightweight FastAPI wrapper and a minimal React UI for interactive local testing.

## Project layout

- `src/bg3sim/domain`: Core combat rules and value objects.
- `src/bg3sim/engine`: Simulation mechanics and resolution routines.
- `src/bg3sim/reporting`: Metrics and plotting helpers.
- `src/bg3sim/application`: Use-case orchestration services.
- `src/bg3sim/api`: FastAPI transport layer.
- `frontend`: Vite + React + TypeScript UI.

## Backend: run locally

### 1. Install Python dependencies

```bash
./env/bin/pip install -e '.[dev]'
```

### 2. Start API server

```bash
./env/bin/uvicorn bg3sim.api.app:app --reload --host 0.0.0.0 --port 8000 --app-dir src
```

### 3. Verify API

```bash
curl http://localhost:8000/health
```

You should get:

```json
{"status":"ok"}
```

## Frontend: run locally

Node.js and npm are required.

### 1. Install frontend dependencies

```bash
cd frontend
npm install
```

### 2. Configure API URL (optional)

```bash
cp .env.example .env
```

By default, the frontend uses `http://localhost:8000`.

### 3. Start Vite dev server

```bash
npm run dev
```

Open the URL printed by Vite (usually `http://localhost:5173`).

## CORS configuration

Backend CORS is preconfigured for local Vite hosts:

- `http://localhost:5173`
- `http://127.0.0.1:5173`
- `http://localhost:4173`
- `http://127.0.0.1:4173`

Override allowed origins with:

```bash
BG3SIM_CORS_ORIGINS='http://localhost:5173,http://localhost:3000'
```

## Tests

### Backend tests

```bash
./env/bin/pytest
```

### Frontend tests

```bash
cd frontend
npm run test
```

## Current API endpoints

- `GET /health`
- `POST /api/v1/simulations/turns`
- `POST /api/v1/simulations/sweep/ac`
