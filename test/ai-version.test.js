const test = require("node:test");
const assert = require("node:assert/strict");
const { createIsolatedTestDatabase } = require("./helpers/test-db");

let testDbHandle;
let aiDb;
let app;

test.before(async () => {
    testDbHandle = await createIsolatedTestDatabase("task_ai_test");
    process.env.DATABASE_URL = testDbHandle.connectionString;
    aiDb = require("../ai-version/db");
    app = require("../ai-version/app");
    await aiDb.initialize();
});

test.after(async () => {
    if (aiDb) {
        await aiDb.pool.end();
    }
    if (testDbHandle) {
        await testDbHandle.drop();
    }
});

test("isolated AI PostgreSQL version preserves CRUD and seeds only when empty", async (t) => {
    const countBefore = await aiDb.pool.query("SELECT COUNT(*)::int AS count FROM tasks");
    assert.equal(countBefore.rows[0].count, 3);

    await aiDb.initialize();
    const countAfter = await aiDb.pool.query("SELECT COUNT(*)::int AS count FROM tasks");
    assert.equal(countAfter.rows[0].count, 3);

    const server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    t.after(() => server.close());

    let response = await fetch(`${baseUrl}/tasks`);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).length, 3);

    response = await fetch(`${baseUrl}/tasks/not-a-number`);
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: "Task not found" });

    response = await fetch(`${baseUrl}/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "AI version check" })
    });
    assert.equal(response.status, 201);
    const created = await response.json();
    assert.equal(created.title, "AI version check");
    assert.equal(created.done, false);

    response = await fetch(`${baseUrl}/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({})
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
        body: JSON.stringify({ done: true })
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
        id: created.id,
        title: "AI version check",
        done: true
    });

    response = await fetch(`${baseUrl}/tasks/${created.id}`, {
        method: "DELETE"
    });
    assert.equal(response.status, 204);
    assert.equal(await response.text(), "");
});
