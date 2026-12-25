const test = require("node:test");
const assert = require("node:assert/strict");
const { createIsolatedTestDatabase } = require("./helpers/test-db");

let testDbHandle;
let app;
let dbModule;

test.before(async () => {
    testDbHandle = await createIsolatedTestDatabase("task_app_test");
    process.env.DATABASE_URL = testDbHandle.connectionString;
    dbModule = require("../db");
    app = require("../app");
    await dbModule.initDatabase();
});

test.after(async () => {
    if (dbModule) {
        await dbModule.closeDatabase();
    }
    if (testDbHandle) {
        await testDbHandle.drop();
    }
});

test("initialization seeds exactly three tasks and does not duplicate on restart", async () => {
    const initial = await dbModule.pool.query("SELECT COUNT(*)::int AS count FROM tasks");
    assert.equal(initial.rows[0].count, 3);

    await dbModule.initDatabase();
    const afterRestart = await dbModule.pool.query("SELECT COUNT(*)::int AS count FROM tasks");
    assert.equal(afterRestart.rows[0].count, 3);
});

test("PostgreSQL-backed CRUD endpoints work", async (t) => {
    const server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    t.after(() => server.close());

    let response = await fetch(`${baseUrl}/health`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { status: "ok", database: "ok" });

    response = await fetch(`${baseUrl}/tasks`);
    assert.equal(response.status, 200);
    const tasks = await response.json();
    assert.equal(tasks.length, 3);
    assert.deepEqual(tasks[0], {
        id: 1,
        title: "Learn Express",
        done: false
    });

    response = await fetch(`${baseUrl}/tasks/1`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), tasks[0]);

    response = await fetch(`${baseUrl}/tasks/999`);
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: "Task not found" });

    response = await fetch(`${baseUrl}/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Persisted task" })
    });
    assert.equal(response.status, 201);
    const created = await response.json();
    assert.equal(created.title, "Persisted task");
    assert.equal(created.done, false);
    assert.equal(Number.isInteger(created.id), true);

    response = await fetch(`${baseUrl}/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Already done task", done: true })
    });
    assert.equal(response.status, 201);
    const createdDone = await response.json();
    assert.equal(createdDone.done, true);

    response = await fetch(`${baseUrl}/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "   " })
    });
    assert.equal(response.status, 400);

    response = await fetch(`${baseUrl}/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({})
    });
    assert.equal(response.status, 400);

    response = await fetch(`${baseUrl}/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Bad done", done: "yes" })
    });
    assert.equal(response.status, 400);

    response = await fetch(`${baseUrl}/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{"
    });
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: "Invalid JSON body" });

    response = await fetch(`${baseUrl}/tasks/${created.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Updated task", done: true })
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
        id: created.id,
        title: "Updated task",
        done: true
    });

    response = await fetch(`${baseUrl}/tasks/${created.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: " ", done: true })
    });
    assert.equal(response.status, 400);

    response = await fetch(`${baseUrl}/tasks/999`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Missing", done: false })
    });
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: "Task not found" });

    response = await fetch(`${baseUrl}/tasks/${created.id}`, {
        method: "DELETE"
    });
    assert.equal(response.status, 204);
    assert.equal(await response.text(), "");

    response = await fetch(`${baseUrl}/tasks/${created.id}`);
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: "Task not found" });

    response = await fetch(`${baseUrl}/tasks/999`, {
        method: "DELETE"
    });
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: "Task not found" });
});
