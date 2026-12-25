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

## Stage 6: AI vs me

An isolated alternative PostgreSQL + Docker Compose implementation lives in `ai-version/` (`ai-version/app.js`, `ai-version/db.js`, `ai-version/Dockerfile`, `ai-version/compose.yaml`, `ai-version/.env.example`). It runs on separate ports (`3002` API, `5433` PostgreSQL), container names (`taskapi-ai`, `taskdb-ai`), and named volume (`ai_taskdata`) so it never touches the main stack.

Both stacks were built and verified live with Docker Compose:
- Main stack (`taskapi` / `taskdb` on `3000`/`5432`): `whoami` returned `node`, `/health` returned `{"status":"ok","database":"ok"}`, 3 seed rows verified, full CRUD + Compose restart persistence passed.
- AI stack (`taskapi-ai` / `taskdb-ai` on `3002`/`5433`): `whoami` returned `root`, `/health` returned `{"status":"ok"}`, 3 seed rows verified, `POST` → `PUT` → `DELETE` passed, then stopped cleanly with `docker compose -f ai-version/compose.yaml down`.

### `git diff --no-index --stat` Summary

- `db.js` vs `ai-version/db.js`: 1 file changed, 39 insertions(+), 114 deletions(-)
- `app.js` vs `ai-version/app.js`: 1 file changed, 51 insertions(+), 149 deletions(-)
- `Dockerfile` vs `ai-version/Dockerfile`: 1 file changed, 3 insertions(+), 5 deletions(-)
- `compose.yaml` vs `ai-version/compose.yaml`: 1 file changed, 11 insertions(+), 14 deletions(-)

### Exact Prompt Used to Generate `ai-version/`

> Build a standalone, isolated alternative implementation of the PostgreSQL + Docker Compose Task API inside `ai-version/`. Do not modify the root implementation. Include `package.json`, `package-lock.json`, `Dockerfile`, `.dockerignore`, `compose.yaml`, `.env.example`, `db.js`, `app.js`, and `README.md`. Use separate container names (`taskapi-ai`, `taskdb-ai`), separate ports (`3002`, `5433`), and a separate named volume (`ai_taskdata`). Implement the `tasks` table (`id SERIAL PRIMARY KEY`, `title TEXT NOT NULL`, `done BOOLEAN NOT NULL DEFAULT FALSE`), seed three tasks only when empty, and implement `GET /health`, `GET /tasks`, `GET /tasks/:id`, `POST /tasks`, `PUT /tasks/:id`, and `DELETE /tasks/:id` with parameterized SQL (`$1`, `$2`, ...), `RETURNING *`, validation, and JSON 400/404 responses.

### Concrete Differences

1. **Container user (`Dockerfile`):** The main `taskapi` container runs as the non-root **`node`** user (`USER node`), whereas `taskapi-ai` omits `USER` and runs as **`root`** (verified via `docker exec ... whoami`).
2. **Seed-once concurrency (`db.js`):** The main implementation acquires `pg_advisory_xact_lock($1)` inside its startup transaction before checking `COUNT(*)`, preventing duplicate seeding under concurrent startups. `ai-version/db.js` runs a plain `SELECT COUNT(*)` inside `BEGIN...COMMIT`, which can race if two containers initialize an empty database simultaneously.
3. **Update query strategy (`PUT /tasks/:id`):** The main implementation runs `getTaskById` first and then executes `UPDATE`, whereas `ai-version` performs a single atomic `UPDATE tasks SET title = COALESCE($1, title), done = COALESCE($2, done) WHERE id = $3 RETURNING ...`.
4. **Operational & API completeness:** The main stack validates `DATABASE_URL` immediately on load, listens for `pool.on("error")`, handles `SIGINT`/`SIGTERM` graceful shutdown, sets `restart: unless-stopped`, reports `{ "status": "ok", "database": "ok" }` on `/health`, and includes Swagger UI (`/docs`), `search`/`done`/`sort` filters, and `/stats`. `ai-version` omits graceful shutdown, pool error logging, restart policy, and optional extras.
5. **Base image & dependencies:** Main uses `node:22-alpine` (86 production packages, including `swagger-ui-express`), whereas `ai-version` uses `node:20-alpine` (81 production packages, 0 reported `npm` vulnerabilities).

### What the AI Did Better

- Single-statement atomic `COALESCE` `UPDATE` in `ai-version/db.js` reduces database round-trips from two queries to one and eliminates the read-then-write race condition.
- Smaller, focused dependency footprint with `0 vulnerabilities` reported during `npm ci --omit=dev`.
- Multi-row parameterized seed insert (`VALUES ($1, $2), ($3, $4), ($5, $6)`) instead of three sequential `INSERT` round-trips.

### What the AI Got Wrong or Overlooked

- Ran the API container as `root` instead of a non-root user.
- Omitted `pg_advisory_xact_lock` around seed-on-empty, leaving a concurrent startup race.
- Omitted `DATABASE_URL` fail-fast validation, idle pool error handling, `SIGINT`/`SIGTERM` graceful shutdown, and `restart: unless-stopped`.
- Returned only `{ "status": "ok" }` from `/health` without reporting database status explicitly.

### What the Original Prompt Failed to Specify

The prompt did not require a non-root Docker user, `restart: unless-stopped`, advisory locking for concurrent seeding, fail-fast environment validation, graceful shutdown handlers, detailed `/health` database status reporting, OpenAPI/Swagger parity, or optional query/stats endpoints.

### Improved Prompt

> Build an isolated PostgreSQL + Docker Compose Task API inside `ai-version/` using separate ports (`3002`/`5433`), container names (`taskapi-ai`/`taskdb-ai`), and volume (`ai_taskdata`). Run the container as a non-root user (`USER node`), configure `restart: unless-stopped` and a `pg_isready` health check, fail fast if `DATABASE_URL` is missing, log idle pool errors, handle `SIGINT`/`SIGTERM` graceful shutdown, guard seed-on-empty with `pg_advisory_xact_lock`, use single-statement atomic `COALESCE` updates with `RETURNING`, report database status on `/health`, and preserve parameterized SQL with JSON 400/404 validation.

This improved prompt prevents root-container execution, closes the concurrent-seeding race, and keeps the AI's cleaner single-query `COALESCE` update while explicitly requiring operational hardening.

## Repository

GitHub: [dhruvrathod45/taskapi](https://github.com/dhruvrathod45/taskapi)
