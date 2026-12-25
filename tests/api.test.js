const { describe, it, before, after } = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");

const TEST_DB_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "task-api-week3-test-"));
const TEST_DB_PATH = path.join(TEST_DB_DIR, "tasks.db");

// Set environment DB_PATH before importing db
process.env.DB_PATH = TEST_DB_PATH;
const { createDbConnection, db: testDb } = require("../db");
const app = require("../app");

describe("Week 3 · Assignment A2 — SQLite CRUD API Test Suite", () => {
    let server;
    let baseUrl;
    const additionalConnections = [];

    before(() => {
        return new Promise((resolve) => {
            server = app.listen(0, () => {
                const port = server.address().port;
                baseUrl = `http://localhost:${port}`;
                resolve();
            });
        });
    });

    after(() => {
        return new Promise((resolve) => {
            server.close(() => {
                for (const connection of additionalConnections) {
                    connection.close();
                }
                testDb.close();
                fs.rmSync(TEST_DB_DIR, { recursive: true, force: true });
                resolve();
            });
        });
    });

    // 1. Stage 0 Checkpoint: Database & Seed on Empty
    describe("Stage 0: Database Creation and Seeding", () => {
        it("should auto-create tasks.db file and tasks table with initial 3 seeds", () => {
            assert.strictEqual(fs.existsSync(TEST_DB_PATH), true);
            const count = testDb.prepare("SELECT COUNT(*) AS count FROM tasks").get();
            assert.strictEqual(count.count, 3);
        });

        it("should NOT duplicate seed data on second initialization / restart", () => {
            // Re-run createDbConnection on same DB
            const reconnectedDb = createDbConnection(TEST_DB_PATH);
            additionalConnections.push(reconnectedDb);
            const count = reconnectedDb.prepare("SELECT COUNT(*) AS count FROM tasks").get();
            assert.strictEqual(count.count, 3);
        });
    });

    // 2. Stage 1 Checkpoint: Read Endpoints
    describe("Stage 1: Read Endpoints (GET /tasks, GET /tasks/:id)", () => {
        it("GET /tasks should return 200 with all tasks and boolean 'done' values", async () => {
            const res = await fetch(`${baseUrl}/tasks`);
            assert.strictEqual(res.status, 200);
            const tasks = await res.json();
            assert.strictEqual(Array.isArray(tasks), true);
            assert.strictEqual(tasks.length >= 3, true);
            assert.strictEqual(typeof tasks[0].id, "number");
            assert.strictEqual(typeof tasks[0].title, "string");
            assert.strictEqual(typeof tasks[0].done, "boolean");
        });

        it("GET /tasks/1 should return 200 with task 1", async () => {
            const res = await fetch(`${baseUrl}/tasks/1`);
            assert.strictEqual(res.status, 200);
            const task = await res.json();
            assert.strictEqual(task.id, 1);
            assert.strictEqual(task.title, "Learn Express");
            assert.strictEqual(task.done, false);
        });

        it("GET /tasks/9999 should return 404 with error message", async () => {
            const res = await fetch(`${baseUrl}/tasks/9999`);
            assert.strictEqual(res.status, 404);
            const body = await res.json();
            assert.strictEqual(body.error, "Task 9999 not found");
        });

        it("GET /tasks/abc (non-numeric ID) should return 404 with error message", async () => {
            const res = await fetch(`${baseUrl}/tasks/abc`);
            assert.strictEqual(res.status, 404);
            const body = await res.json();
            assert.strictEqual(body.error, "Task abc not found");
        });
    });

    // 3. Stage 2 Checkpoint: Create Tasks
    describe("Stage 2: Create Tasks (POST /tasks)", () => {
        it("POST /tasks with valid title should return 201 and generated ID", async () => {
            const res = await fetch(`${baseUrl}/tasks`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ title: "Master SQLite with Express" })
            });
            assert.strictEqual(res.status, 201);
            const task = await res.json();
            assert.strictEqual(typeof task.id, "number");
            assert.strictEqual(task.title, "Master SQLite with Express");
            assert.strictEqual(task.done, false);
        });

        it("POST /tasks with missing title should return 400", async () => {
            const res = await fetch(`${baseUrl}/tasks`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({})
            });
            assert.strictEqual(res.status, 400);
            const body = await res.json();
            assert.strictEqual(body.error, "Title is required");
        });

        it("POST /tasks with empty string / whitespace title should return 400", async () => {
            const res = await fetch(`${baseUrl}/tasks`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ title: "    " })
            });
            assert.strictEqual(res.status, 400);
            const body = await res.json();
            assert.strictEqual(body.error, "Title is required");
        });
    });

    // 4. Stage 3 Checkpoint: Update and Delete
    describe("Stage 3: Update and Delete (PUT /tasks/:id, DELETE /tasks/:id)", () => {
        let createdTaskId;

        before(async () => {
            const res = await fetch(`${baseUrl}/tasks`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ title: "Task for update and delete test" })
            });
            const created = await res.json();
            createdTaskId = created.id;
        });

        it("PUT /tasks/:id with updated title and done=true should return 200", async () => {
            const res = await fetch(`${baseUrl}/tasks/${createdTaskId}`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ title: "Updated Test Task", done: true })
            });
            assert.strictEqual(res.status, 200);
            const updated = await res.json();
            assert.strictEqual(updated.id, createdTaskId);
            assert.strictEqual(updated.title, "Updated Test Task");
            assert.strictEqual(updated.done, true);
        });

        it("PUT /tasks/:id with empty title should return 400", async () => {
            const res = await fetch(`${baseUrl}/tasks/${createdTaskId}`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ title: "   " })
            });
            assert.strictEqual(res.status, 400);
            const body = await res.json();
            assert.strictEqual(body.error, "Title cannot be empty");
        });

        it("PUT /tasks/9999 (unknown ID) should return 404", async () => {
            const res = await fetch(`${baseUrl}/tasks/9999`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ title: "Non-existent task" })
            });
            assert.strictEqual(res.status, 404);
            const body = await res.json();
            assert.strictEqual(body.error, "Task 9999 not found");
        });

        it("DELETE /tasks/:id should return 204 with empty body", async () => {
            const res = await fetch(`${baseUrl}/tasks/${createdTaskId}`, {
                method: "DELETE"
            });
            assert.strictEqual(res.status, 204);
            const text = await res.text();
            assert.strictEqual(text, "");
        });

        it("GET /tasks/:id after DELETE should return 404", async () => {
            const res = await fetch(`${baseUrl}/tasks/${createdTaskId}`);
            assert.strictEqual(res.status, 404);
        });

        it("DELETE /tasks/9999 (unknown ID) should return 404", async () => {
            const res = await fetch(`${baseUrl}/tasks/9999`, {
                method: "DELETE"
            });
            assert.strictEqual(res.status, 404);
            const body = await res.json();
            assert.strictEqual(body.error, "Task 9999 not found");
        });
    });

    // 5. Stage 4 & Stretch Goals: SQL Safety, Extras, Search, Filter, Stats
    describe("SQL Injection Safety & Optional Extras", () => {
        it("should safely handle SQL injection payloads in title creation without syntax errors or injection", async () => {
            const maliciousTitle = "Robert'); DROP TABLE tasks;--";
            const res = await fetch(`${baseUrl}/tasks`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ title: maliciousTitle })
            });
            assert.strictEqual(res.status, 201);
            const created = await res.json();
            assert.strictEqual(created.title, maliciousTitle);

            // Verify table still exists and count is intact
            const tableCheck = testDb.prepare("SELECT COUNT(*) AS count FROM tasks").get();
            assert.strictEqual(typeof tableCheck.count, "number");
        });

        it("GET /tasks?search=Express should return filtered results via SQL LIKE", async () => {
            const res = await fetch(`${baseUrl}/tasks?search=Express`);
            assert.strictEqual(res.status, 200);
            const tasks = await res.json();
            assert.strictEqual(tasks.some(t => t.title.includes("Express")), true);
        });

        it("GET /tasks?done=false should return only pending tasks", async () => {
            const res = await fetch(`${baseUrl}/tasks?done=false`);
            assert.strictEqual(res.status, 200);
            const tasks = await res.json();
            assert.strictEqual(tasks.every(t => t.done === false), true);
        });

        it("GET /stats should return aggregate counts computed with SQL", async () => {
            const res = await fetch(`${baseUrl}/stats`);
            assert.strictEqual(res.status, 200);
            const stats = await res.json();
            assert.strictEqual(typeof stats.total, "number");
            assert.strictEqual(typeof stats.completed, "number");
            assert.strictEqual(typeof stats.pending, "number");
            assert.strictEqual(stats.total, stats.completed + stats.pending);
        });
    });
});
