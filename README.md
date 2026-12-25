# Task API — Week 3 Assignment A2

A Node.js and Express CRUD API backed by SQLite. It carries the Week 2 task API's routes forward with persistent task storage, SQL-based optional queries, and Swagger documentation.

## Technologies and features

- Node.js, Express, SQLite, and `better-sqlite3`
- Swagger UI / OpenAPI
- Parameterized SQL for task values
- Automatic table creation and seed-on-empty behavior
- Optional task search, completion filtering, sorting, and statistics
- Automated tests with isolated temporary databases

## Architecture

`app.js` implements the HTTP routes and request validation. `db.js` creates the SQLite connection, table, and initial seed rows, and maps stored `0`/`1` values to JSON booleans. The API and DB Browser use the same file: `database/tasks.db`.

```text
task-api/
├── ai-version/
│   └── app.js                  # Isolated AI-rematch CRUD API
├── database/
│   └── tasks.db                # Generated local database; ignored by Git
├── screenshots/
│   └── .gitkeep                # Kept for optional evidence files
├── test/
│   ├── ai-version.test.js      # AI rematch CRUD and validation tests
│   ├── app.test.js             # Assignment CRUD and persistence tests
│   └── optional-features.test.js # Optional filter/sort/stats tests
├── tests/
│   └── api.test.js             # Assignment CRUD/database tests
├── .gitignore
├── app.js
├── db.js
├── openapi.json
├── package.json
├── package-lock.json
└── queries.sql                 # Stage 4 SQL examples
```

The AI rematch keeps its own `ai-version/tasks.db`, also ignored by Git. Tests use disposable databases in the operating system's temporary directory and clean them up.

## SQLite and persistence

SQLite is a serverless database stored in a file, so it needs no separate service and keeps records after the Node.js process stops. By default, the database is `database/tasks.db`; the application creates its parent directory and file automatically. The `DB_PATH` environment variable can select a different database file.

The `tasks` table is created if absent:

```sql
CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    done INTEGER NOT NULL DEFAULT 0
);
```

At startup the application counts rows and inserts three example tasks in a transaction only if the table is empty. Restarting with existing rows does not add duplicate seeds. An empty table is seeded on the next startup.

## Installation and running

```powershell
npm install
npm start
```

The API listens at `http://localhost:3000`. Swagger UI is at `http://localhost:3000/docs`. For auto-reload during development:

```powershell
npm run dev
```

To change the port in PowerShell:

```powershell
$env:PORT = "3001"
npm start
```

## API endpoints

| Method | Path | Success | Behavior |
|---|---|---:|---|
| GET | `/` | 200 | API metadata |
| GET | `/health` | 200 | Health check |
| GET | `/tasks` | 200 | List tasks; supports query options below |
| GET | `/tasks/:id` | 200 | Return a task |
| POST | `/tasks` | 201 | Create a task; `done` defaults to `false` |
| PUT | `/tasks/:id` | 200 | Update title and/or completion state |
| DELETE | `/tasks/:id` | 204 | Delete a task; empty response body |
| GET | `/stats` | 200 | SQL-computed task counts |
| GET | `/docs` | 200 | Swagger UI |

Task responses use this shape:

```json
{ "id": 1, "title": "Learn Express", "done": false }
```

### List and optional queries

`GET /tasks` returns an array. Optional query parameters:

- `search=milk` filters titles using SQL `LIKE`.
- `done=true`, `done=false`, `done=1`, or `done=0` filters completion state; other values return 400.
- `sort=title` or `sort=asc` sorts titles ascending; `sort=desc` sorts descending. Without these, rows are ordered by ID.

`GET /stats` returns `total`, `completed`, and `pending`; `remaining` is also included as an alias for `pending`.

### Read one task

`GET /tasks/1` returns the task. An unknown ID returns HTTP 404:

```json
{ "error": "Task 999 not found" }
```

### Create

`POST /tasks`, JSON request:

```json
{ "title": "Buy milk" }
```

HTTP 201 response:

```json
{ "id": 4, "title": "Buy milk", "done": false }
```

Missing, non-string, empty, or whitespace-only titles return HTTP 400 with `{"error":"Title is required"}`.

### Update

`PUT /tasks/4`, JSON request:

```json
{ "title": "Buy milk", "done": true }
```

HTTP 200 response:

```json
{ "id": 4, "title": "Buy milk", "done": true }
```

Invalid title or non-boolean `done` returns HTTP 400. Unknown IDs return HTTP 404.

### Delete

`DELETE /tasks/4` returns HTTP 204 with no body. Unknown IDs return HTTP 404.

## Stage 4: SQL explored in DB Browser

These queries are run manually against `database/tasks.db`; the application does not run the update or delete statements:

```sql
SELECT * FROM tasks;
SELECT * FROM tasks WHERE done = 1;
SELECT COUNT(*) FROM tasks;
UPDATE tasks SET done = 1;
DELETE FROM tasks WHERE done = 1;
```

Changes made in DB Browser are visible through the API because both access the same file.

## Screenshots

Screenshots were intentionally skipped for this submission. No screenshot is claimed or embedded.

## Tests and persistence check

Run the automated test suite:

```powershell
npm test
```

It exercises the hand-built API and isolated AI rematch, including seed counts, CRUD status codes and response formats, input validation, optional SQL filters/sorting/stats, unknown IDs, and the empty-body 204 response. Each suite uses and removes its own temporary database.

For a manual persistence check, create a task, stop the server, restart it, and retrieve that task. It should remain present without reseeding duplicates.

## Stage 6: AI vs. me

The hand-built implementation is the root `app.js` plus `db.js`: route handling and database initialization are separate, and it additionally includes the root/health/docs routes and optional search/filter/sort/statistics features.

The isolated AI implementation is `ai-version/app.js`. It uses the same table, transaction-based seed, prepared statements, JSON boolean conversion, and the five task endpoints. Its initial version kept routes and database setup together and did not implement the optional extras. The initial version also failed to guard non-numeric IDs before binding them to SQLite and did not reject array request bodies. These are concrete differences found by inspecting and exercising the code.

### Prompt history and rematch

The exact prompt used for the initial AI implementation was not saved when that version was first generated. To avoid presenting a reconstructed prompt as a verbatim historical record, this section labels it as a reconstruction:

> **Reconstructed initial prompt, not a verbatim transcript:** Create an isolated AI-generated JavaScript/Express implementation of the task CRUD API backed by SQLite and `better-sqlite3`. Keep the main implementation untouched. Create a `tasks` table with integer auto-increment `id`, text `title`, and integer `done`; seed three examples only when the table is empty; implement the five CRUD endpoints with parameterized SQL and the expected 200, 201, 204, 400, and 404 outcomes.

What that baseline specification failed to state explicitly: validate malformed/non-numeric IDs before SQLite binding; reject arrays as request bodies; return JSON for malformed JSON requests; make the database path configurable for isolated tests; and test every endpoint rather than only startup and seed behavior.

### Improved prompt used for the follow-up

> Improve only `ai-version/app.js`; do not modify the hand-built root implementation or its database. Keep the existing SQLite schema, transactional seed-on-empty behavior, and five CRUD routes. Validate IDs as positive safe integers and return JSON 404 for invalid or unknown IDs. Reject missing/blank titles and invalid update bodies with JSON 400 responses; return JSON 400 for malformed JSON, and do not expose stack traces. Preserve parameterized SQL, database-generated IDs, boolean JSON values, and an empty-body 204 delete. Allow the AI database path to be overridden with `AI_TASK_DB_PATH`, then add isolated tests that verify seed count, read/create/update/delete, validation, invalid IDs, status codes, and response formats without touching the main database.

The follow-up implementation now has those ID/body/error checks and a test-only database-path override. Its automated test exercises the CRUD cycle, three initial seeds, missing-title validation, invalid IDs, malformed JSON, and 204 deletion. `npm test` verifies this implementation alongside the hand-built API.

## Repository

GitHub: [dhruvrathod45/taskapi](https://github.com/dhruvrathod45/taskapi)
