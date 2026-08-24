# Week 8 Midterm — Centralized Middleware & Master Orchestration (CC106)

Production-grade Express API demonstrating **centralized environment validation**, a
**single global error handler**, and one **master docker-compose.yml** unifying
Node.js, MongoDB, and Redis — integrating the technologies from Weeks 1–7.

## Architecture

```
                    ┌────────────────────────────┐
   Browser/Client ──▶  backend-api (Node 22)     │
                    │  · REST  /api/*            │
                    │  · WS    ws://…/port 3000  │
                    │  · config/env.js  ◀────────┼── env vars (fail-fast guard)
                    │  · errorHandler.js ◀───────┼── every error → clean JSON
                    └─────────┬─────────┬────────┘
                              │         │
                 ┌────────────▼──┐   ┌──▼──────────────┐
                 │ mongo-db 7.0  │   │ redis-cache 7   │
                 │ volume: data  │   │ volume: /data   │
                 └───────────────┘   └─────────────────┘
```

## Project Layout

| Path | Purpose |
|---|---|
| `config/env.js` | Phase A — `validateEnv()` refuses to boot if `PORT`, `MONGO_URI`, or `REDIS_URL` are missing; exports central `config` |
| `middleware/errorHandler.js` | Phase B — 4-arg Express middleware; every unhandled error returns `{ success, error }`; stack traces only when `NODE_ENV=development` |
| `server.js` | REST routes + WebSocket broadcast on one port; retry-wrapped Mongo/Redis connects |
| `docker-compose.yml` | Master orchestration: `backend-api`, `mongo-db:7.0`, `redis:7-alpine` + named volumes |
| `Dockerfile` | `node:22-alpine`, layer-cached dependency install |

## Quickstart

```bash
cp .env.example .env        # only needed for bare-metal runs; compose injects its own
docker compose up --build -d
docker compose logs -f backend-api
```

## Endpoints

| Route | Description |
|---|---|
| `GET /api/health` | Mongo + Redis connectivity status |
| `GET /api/visits` | Redis `INCR` counter |
| `POST /api/sensors` | Create IoT sensor document (MongoDB) |
| `GET /api/sensors` | List active sensors |
| `GET /api/boom` | Deliberate failure proving the centralized error handler (HTTP 418) |
| WebSocket `ws://localhost:3000` | Broadcast chat: send `{"username":"…","text":"…"}` |

## Verification Sequence

```bash
docker compose up --build -d
docker compose logs -f backend-api
docker compose ps
curl http://localhost:3000/api/health
docker compose down
```
