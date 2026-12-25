# Task API — Week 1 Assignment A3: Containerize Your Stack

A Node.js and Express CRUD API migrated from SQLite to **PostgreSQL** and containerized with **Docker** and **Docker Compose**. A new developer can clone the repository, copy `.env.example` to `.env`, and start the entire API + PostgreSQL stack with one command.

## Project Overview

This repository preserves the Week 2 / Week 3 Task API contract (`GET`, `POST`, `PUT`, `DELETE` on `/tasks`, optional query filters, `/stats`, `/health`, and Swagger UI at `/docs`) while replacing file-based SQLite storage with a real PostgreSQL 16 database running in Docker with a persistent named volume (`taskdata`).

## Technology Stack

- **Runtime & Framework:** Node.js 22 (Alpine in Docker), Express 5
- **Database:** PostgreSQL 16 (`postgres:16-alpine`), `pg` (`node-postgres`)
- **Configuration:** `dotenv`, `.env` (gitignored), `.env.example` (tracked)
- **Containers:** Docker, Docker Compose (`compose.yaml`)
- **API Docs:** OpenAPI 3.0 (`openapi.json`) + Swagger UI (`/docs`)
- **Tests:** Node.js built-in test runner (`node --test`) using isolated temporary PostgreSQL databases

## Architecture

- **`app.js`** — Express server, routes, request validation, error handling, and graceful startup/shutdown (`initDatabase()` runs before `app.listen()`).
- **`db.js`** — Central PostgreSQL pool (`DATABASE_URL`), schema creation, transactional seed-once logic with a PostgreSQL advisory lock, parameterized CRUD/query helpers (`$1`, `$2`, ...), stats aggregation, and health check (`SELECT 1`).
- **`Dockerfile`** — Multi-layer `node:22-alpine` image installing production dependencies only (`npm ci --omit=dev`) and running as the non-root `node` user.
- **`compose.yaml`** — Orchestrates two services:
  - `db` (`postgres:16-alpine`) with a persistent named volume (`taskdata:/var/lib/postgresql/data`) and `pg_isready` health check.
  - `api` (built from `Dockerfile`) waiting on `db` (`condition: service_healthy`) and connecting via `postgres://...@db:5432/...` (never `localhost` inside the container).
- **`openapi.json`** — OpenAPI 3.0 specification served at `/docs`.

```text
task-api/
├── ai-version/                 # Isolated bonus AI-rematch implementation
├── test/
│   ├── helpers/test-db.js      # Isolated temporary PostgreSQL DB helper
│   ├── app.test.js             # Seed + CRUD + validation tests
│   └── optional-features.test.js # Search, filter, sort, and stats tests
├── tests/
│   └── api.test.js             # Comprehensive A3 PostgreSQL API suite
├── .dockerignore
├── .env.example                # Safe placeholder env configuration (tracked)
├── .gitignore                  # Ignores .env, node_modules, local DBs
├── app.js
├── compose.yaml
├── db.js
├── Dockerfile
├── openapi.json
├── package.json
└── package-lock.json
```

## Prerequisites

- **Docker Desktop** (or Docker Engine with Docker Compose plugin v2+)
- **Node.js 20+** and **npm** (only needed if running the API or tests on the host machine)
- **Git**

Verify Docker is installed and running:

```bash
docker --version
docker compose version
docker info
```

## Quick Start (One Command)

### macOS / Linux / Git Bash

```bash
git clone https://github.com/dhruvrathod45/taskapi.git
cd taskapi
cp .env.example .env
# Edit .env and replace change_me_local_dev with your own URL-safe password
docker compose up --build
```

### Windows PowerShell

```powershell
git clone https://github.com/dhruvrathod45/taskapi.git
cd taskapi
Copy-Item .env.example .env
# Edit .env and replace change_me_local_dev with your own URL-safe password
docker compose up --build
```

Once running:
- **API:** http://localhost:3000
- **Health Check:** http://localhost:3000/health
- **Swagger UI:** http://localhost:3000/docs

## Environment Variables & `.env.example`

Database credentials are never hardcoded in source code or committed to Git. `.env` and `.env.*` are ignored by `.gitignore`, while `.env.example` is tracked with safe placeholders:

| Variable | Purpose | Example |
|---|---|---|
| `POSTGRES_DB` | Database name created by PostgreSQL | `tasks` |
| `POSTGRES_USER` | PostgreSQL user | `postgres` |
| `POSTGRES_PASSWORD` | Development password (use URL-safe chars) | `change_me_local_dev` |
| `DATABASE_URL` | Host-side connection string (uses `localhost`) | `postgres://postgres:change_me_local_dev@localhost:5432/tasks` |
| `PORT` | Host port mapped to the API container's port `3000` | `3000` |

> **Important:** Inside Docker Compose, `compose.yaml` constructs `DATABASE_URL` using the service hostname **`db`** (`postgres://...@db:5432/tasks`). When running Node.js directly on your host machine, `.env` uses **`localhost`** (`postgres://...@localhost:5432/tasks`).

### Running the API Locally Against Dockerized PostgreSQL

```powershell
npm install
npm start       # runs node app.js using DATABASE_URL from .env
npm run dev     # runs nodemon app.js for auto-reload
```

## Database Schema & Seed-Once Behaviour

On startup, `initDatabase()` creates the `tasks` table if it does not already exist:

```sql
CREATE TABLE IF NOT EXISTS tasks (
    id SERIAL PRIMARY KEY,
    title TEXT NOT NULL,
    done BOOLEAN NOT NULL DEFAULT FALSE
);
```

Inside a transaction guarded by `pg_advisory_xact_lock`, the app checks `SELECT COUNT(*)::int AS count FROM tasks`. Only when the count is `0` does it insert three example tasks:

1. `Learn Express` (`done = false`)
2. `Build CRUD API` (`done = false`)
3. `Push to GitHub` (`done = false`)

Restarting the server or recreating containers will **not** duplicate seed records.

## API Endpoints

| Method | Endpoint | Success | Purpose |
|---|---|---:|---|
| GET | `/` | 200 | API metadata |
| GET | `/health` | 200 | Checks PostgreSQL connectivity with `SELECT 1` (`503` if unavailable) |
| GET | `/tasks` | 200 | Retrieve all tasks (supports `search`, `done`, `sort`) |
| GET | `/tasks/:id` | 200 | Retrieve one task by ID |
| POST | `/tasks` | 201 | Create a task (`title` required, `done` optional boolean defaulting to `false`) |
| PUT | `/tasks/:id` | 200 | Update a task's `title` and/or `done` |
| DELETE | `/tasks/:id` | 204 | Delete a task (empty response body) |
| GET | `/stats` | 200 | SQL-computed counts (`total`, `completed`, `pending`, `remaining`) |
| GET | `/docs` | 200 | Swagger UI |

### Request & Response Examples

**Health check (`GET /health`):**
```json
{ "status": "ok", "database": "ok" }
```

**Create (`POST /tasks`):**
```json
{ "title": "Buy milk" }
```
HTTP `201 Created`:
```json
{ "id": 4, "title": "Buy milk", "done": false }
```
Missing, non-string, or blank titles return HTTP `400` (`{ "error": "Title is required" }`). Non-boolean `done` returns HTTP `400` (`{ "error": "done must be a boolean" }`). Malformed JSON returns HTTP `400` (`{ "error": "Invalid JSON body" }`).

**Read one (`GET /tasks/999`):**
HTTP `404 Not Found`:
```json
{ "error": "Task not found" }
```

**Update (`PUT /tasks/4`):**
```json
{ "title": "Buy milk", "done": true }
```
HTTP `200 OK`:
```json
{ "id": 4, "title": "Buy milk", "done": true }
```

**Delete (`DELETE /tasks/4`):**
HTTP `204 No Content` with an empty response body. Unknown or non-numeric IDs return HTTP `404` (`{ "error": "Task not found" }`).

**Optional query parameters on `GET /tasks`:**
- `search=express` — case-insensitive SQL `ILIKE` match on `title` (parameterized).
- `done=true|false|1|0` — filters completion state (invalid values return HTTP `400`).
- `sort=title|asc|desc` — sorts by `title` ascending or descending (default: `id ASC`).

### Actual Tested `curl -i` Output

```text
$ curl.exe -s -i http://localhost:3000/tasks
HTTP/1.1 200 OK
X-Powered-By: Express
Content-Type: application/json; charset=utf-8
Content-Length: 141
ETag: W/"8d-sLx9an9ZooUUIkrNYZGSVgShfjI"
Date: Fri, 25 Dec 2026 09:40:46 GMT
Connection: keep-alive
Keep-Alive: timeout=5

[{"id":1,"title":"Learn Express","done":false},{"id":2,"title":"Build CRUD API","done":false},{"id":3,"title":"Push to GitHub","done":false}]
```

Other helpful `curl` commands (use `curl.exe` in Windows PowerShell):

```bash
curl -i http://localhost:3000/health
curl -i http://localhost:3000/tasks/1
curl -i -X POST http://localhost:3000/tasks -H "Content-Type: application/json" -d '{"title":"Containerize API"}'
curl -i -X PUT http://localhost:3000/tasks/4 -H "Content-Type: application/json" -d '{"done":true}'
curl -i -X DELETE http://localhost:3000/tasks/4
```

## Database Verification Commands

Check running containers and open `psql` inside `taskdb`:

```bash
docker compose ps
docker exec -it taskdb psql -U postgres -d tasks
```

Inside `psql`:

```sql
\dt
SELECT * FROM tasks ORDER BY id;
\q
```

Verified output from the running Compose database:

```text
         List of relations
 Schema | Name  | Type  |  Owner
--------+-------+-------+----------
 public | tasks | table | postgres
(1 row)

 id |     title      | done
----+----------------+------
  1 | Learn Express  | f
  2 | Build CRUD API | f
  3 | Push to GitHub | f
(3 rows)
```

### Database Screenshot

Screenshot capture cannot be performed in this headless CLI environment, so no fabricated image is included. To capture the required genuine evidence at `docs/postgres-database.png`:

1. Ensure the stack is running (`docker compose up -d`).
2. Open a terminal and run:
   ```powershell
   docker exec -it taskdb psql -U postgres -d tasks
   ```
3. Run `\dt` followed by `SELECT * FROM tasks ORDER BY id;`.
4. Take a screenshot showing the connection, table, and rows (or connect with pgAdmin/DBeaver to `localhost:5432`, database `tasks`), and save it as `docs/postgres-database.png`.

## Persistence Verification

Run this test without `-v` (the `-v` flag would delete the named volume `taskdata`):

```bash
# 1. Create a task
curl -i -X POST http://localhost:3000/tasks -H "Content-Type: application/json" -d '{"title":"Persist across restart"}'

# 2. Stop and remove containers (volume taskdata is preserved)
docker compose down

# 3. Start containers again
docker compose up -d

# 4. Confirm the task is still present and seed rows were not duplicated
curl -i http://localhost:3000/tasks
```

This exact flow was verified against the live Compose stack: task `id: 4` (`"Persist across Compose restart"`) remained intact after `docker compose down` followed by `docker compose up -d --wait`, with total count `4` (no duplicate seeds).

## Shutting Down Docker Compose

Stop containers while keeping database data:

```bash
docker compose down
```

Stop containers **and permanently delete** the database volume (only when you intentionally want a fresh database):

```bash
docker compose down -v
```

## Automated Tests

Tests use `node:test` against isolated, disposable PostgreSQL databases created and dropped automatically via `test/helpers/test-db.js` — they never modify your main `tasks` database. Ensure PostgreSQL is running and `.env` is configured, then run:

```bash
npm test
```

## Troubleshooting

- **Docker daemon not reachable (`npipe:////./pipe/dockerDesktopLinuxEngine`):** Start Docker Desktop and wait until the engine status shows running.
- **`Set POSTGRES_PASSWORD in .env` error from Compose:** Copy `.env.example` to `.env` and set `POSTGRES_PASSWORD`.
- **Port `5432` or `3000` already in use:** Stop the conflicting local PostgreSQL service or container, or change `PORT` in `.env` for the API port.
- **API cannot reach database inside Compose:** Verify `DATABASE_URL` inside `compose.yaml` uses `@db:5432` (service name), not `@localhost:5432`.
- **Password authentication failed after changing `.env`:** PostgreSQL reads `POSTGRES_PASSWORD` only when initializing an empty volume. Reset with `docker compose down -v` and `docker compose up --build` if you intentionally want to reinitialize local dev data.
- **URL-parsing errors with special characters in password:** Use URL-safe characters (letters, digits, `_`, `-`) in `POSTGRES_PASSWORD`, or percent-encode them in `DATABASE_URL`.

## Repository

GitHub: [dhruvrathod45/taskapi](https://github.com/dhruvrathod45/taskapi)
