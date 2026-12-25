# AI Version — Isolated PostgreSQL + Docker Task API

This directory holds an isolated AI-generated alternative implementation of the PostgreSQL + Docker Task API for the Stage 6 comparison. It runs on separate ports (`3002` API, `5433` PostgreSQL), container names (`taskapi-ai`, `taskdb-ai`), and volume (`ai_taskdata`) so it never interferes with the main stack.

## Startup

```powershell
cd ai-version
Copy-Item .env.example .env
# Edit .env and set your own URL-safe POSTGRES_PASSWORD
docker compose up --build
```

Stop with:

```powershell
docker compose down
```

