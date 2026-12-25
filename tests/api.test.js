const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { createIsolatedTestDatabase } = require("../test/helpers/test-db");

describe("Week 1 · Assignment A3 — PostgreSQL CRUD API Test Suite", () => {
    let testDbHandle;
    let dbModule;
    let app;
    let server;
    let baseUrl;

    before(async () => {
        testDbHandle = await createIsolatedTestDatabase("task_api_suite");
        process.env.DATABASE_URL = testDbHandle.connectionString;
        dbModule = require("../db");
        app = require("../app");
        await dbModule.initDatabase();

        await new Promise((resolve) => {
            server = app.listen(0, () => {
                const port = server.address().port;
                baseUrl = `http://127.0.0.1:${port}`;
                resolve();
            });
        });
    });

    after(async () => {
        if (server) {
            await new Promise((resolve) => server.close(resolve));
        }
        if (dbModule) {
            await dbModule.closeDatabase();
        }
        if (testDbHandle) {
            await testDbHandle.drop();
        }
    });

    describe("Stage 1: Database Creation and Seeding", () => {
        it("should auto-create tasks table with initial 3 seeds", async () => {
            const { rows } = await dbModule.pool.query("SELECT COUNT(*)::int AS count FROM tasks");
            assert.strictEqual(rows[0].count, 3);
        });

        it("should NOT duplicate seed data on second initialization / restart", async () => {
            await dbModule.initDatabase();
            const { rows } = await dbModule.pool.query("SELECT COUNT(*)::int AS count FROM tasks");
            assert.strictEqual(rows[0].count, 3);
        });
    });

    describe("Stage 2: Read Endpoints (GET /tasks, GET /tasks/:id)", () => {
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
            assert.deepStrictEqual(task, {
                id: 1,
                title: "Learn Express",
                done: false
            });
        });

        it("GET /tasks/9999 should return 404 with error message", async () => {
            const res = await fetch(`${baseUrl}/tasks/9999`);
            assert.strictEqual(res.status, 404);
            const body = await res.json();
            assert.deepStrictEqual(body, { error: "Task not found" });
        });

        it("GET /tasks/abc (non-numeric ID) should return 404 with error message", async () => {
            const res = await fetch(`${baseUrl}/tasks/abc`);
            assert.strictEqual(res.status, 404);
            const body = await res.json();
            assert.deepStrictEqual(body, { error: "Task not found" });
        });
    });

    describe("Stage 3: Create, Update, and Delete", () => {
        let createdTaskId;

        it("POST /tasks with valid title should return 201 and generated ID", async () => {
            const res = await fetch(`${baseUrl}/tasks`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ title: "Master PostgreSQL with Docker" })
            });
            assert.strictEqual(res.status, 201);
            const task = await res.json();
            assert.strictEqual(typeof task.id, "number");
            assert.strictEqual(task.title, "Master PostgreSQL with Docker");
            assert.strictEqual(task.done, false);
            createdTaskId = task.id;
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

        it("POST /tasks with whitespace title should return 400", async () => {
            const res = await fetch(`${baseUrl}/tasks`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ title: "    " })
            });
            assert.strictEqual(res.status, 400);
            const body = await res.json();
            assert.strictEqual(body.error, "Title is required");
        });

        it("PUT /tasks/:id with updated title and done=true should return 200", async () => {
            const res = await fetch(`${baseUrl}/tasks/${createdTaskId}`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ title: "Updated Test Task", done: true })
            });
            assert.strictEqual(res.status, 200);
            const updated = await res.json();
            assert.deepStrictEqual(updated, {
                id: createdTaskId,
                title: "Updated Test Task",
                done: true
            });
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
            assert.deepStrictEqual(body, { error: "Task not found" });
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
            assert.deepStrictEqual(body, { error: "Task not found" });
        });
    });

    describe("SQL Injection Safety & Optional Extras", () => {
        it("should safely handle SQL injection payloads via parameterized queries", async () => {
            const maliciousTitle = "Robert'); DROP TABLE tasks;--";
            const res = await fetch(`${baseUrl}/tasks`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ title: maliciousTitle })
            });
            assert.strictEqual(res.status, 201);
            const created = await res.json();
            assert.strictEqual(created.title, maliciousTitle);

            const { rows } = await dbModule.pool.query("SELECT COUNT(*)::int AS count FROM tasks");
            assert.strictEqual(typeof rows[0].count, "number");
        });

        it("GET /tasks?search=express should match case-insensitively via ILIKE", async () => {
            const res = await fetch(`${baseUrl}/tasks?search=express`);
            assert.strictEqual(res.status, 200);
            const tasks = await res.json();
            assert.strictEqual(tasks.some((t) => t.title.includes("Express")), true);
        });

        it("GET /tasks?done=false should return only pending tasks", async () => {
            const res = await fetch(`${baseUrl}/tasks?done=false`);
            assert.strictEqual(res.status, 200);
            const tasks = await res.json();
            assert.strictEqual(tasks.every((t) => t.done === false), true);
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
