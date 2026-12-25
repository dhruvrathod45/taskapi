const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const os = require("os");
const fs = require("fs");

const testDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "task-api-test-"));
const testDatabase = path.join(testDirectory, "tasks.db");
process.env.TASK_DB_PATH = testDatabase;

const app = require("../app");
const { db } = require("../database");

test("initialization seeds exactly three tasks", () => {
    const count = db.prepare("SELECT COUNT(*) AS count FROM tasks").get();
    assert.equal(count.count, 3);
});

test.after(() => {
    db.close();
    fs.rmSync(testDirectory, { recursive: true, force: true });
});

test("database-backed CRUD endpoints work", async (t) => {
    const server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    const baseUrl = `http://127.0.0.1:${server.address().port}`;

    t.after(() => server.close());

    let response = await fetch(`${baseUrl}/tasks`);
    assert.equal(response.status, 200);
    let tasks = await response.json();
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

    response = await fetch(`${baseUrl}/tasks/${created.id}`, {
        method: "DELETE"
    });
    assert.equal(response.status, 204);
    assert.equal(await response.text(), "");

    response = await fetch(`${baseUrl}/tasks/${created.id}`);
    assert.equal(response.status, 404);

    response = await fetch(`${baseUrl}/tasks/999`, {
        method: "DELETE"
    });
    assert.equal(response.status, 404);
});
