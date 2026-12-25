const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");

const testDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "task-api-ai-test-"));
process.env.AI_TASK_DB_PATH = path.join(testDirectory, "tasks.db");

const app = require("../ai-version/app");
const db = app.locals.db;

test.after(() => {
    db.close();
    fs.rmSync(testDirectory, { recursive: true, force: true });
});

test("improved AI version preserves CRUD behavior and seeds only when empty", async (t) => {
    assert.equal(db.prepare("SELECT COUNT(*) AS count FROM tasks").get().count, 3);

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
    assert.deepEqual(
        { title: created.title, done: created.done },
        { title: "AI version check", done: false }
    );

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
    assert.equal((await response.json()).done, true);

    response = await fetch(`${baseUrl}/tasks/${created.id}`, {
        method: "DELETE"
    });
    assert.equal(response.status, 204);
    assert.equal(await response.text(), "");
});
