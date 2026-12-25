const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");

const testDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "task-api-optional-test-"));
process.env.DB_PATH = path.join(testDirectory, "tasks.db");

const app = require("../app");
const { db } = require("../db");

test.after(() => {
    db.close();
    fs.rmSync(testDirectory, { recursive: true, force: true });
});

test("optional task search, completion filter, sort, and stats use the database", async (t) => {
    db.prepare("INSERT INTO tasks (title, done) VALUES (?, ?)").run("Zebra milk", 1);
    db.prepare("INSERT INTO tasks (title, done) VALUES (?, ?)").run("Alpha task", 0);

    const server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    t.after(() => server.close());

    let response = await fetch(`${baseUrl}/tasks?search=milk`);
    assert.equal(response.status, 200);
    assert.deepEqual((await response.json()).map((task) => task.title), ["Zebra milk"]);

    response = await fetch(`${baseUrl}/tasks?done=true`);
    assert.equal(response.status, 200);
    assert.deepEqual((await response.json()).map((task) => task.title), ["Zebra milk"]);

    response = await fetch(`${baseUrl}/tasks?done=no`);
    assert.equal(response.status, 400);

    response = await fetch(`${baseUrl}/tasks?sort=title`);
    assert.equal(response.status, 200);
    const sortedTasks = await response.json();
    assert.deepEqual(
        sortedTasks.map((task) => task.title),
        [...sortedTasks.map((task) => task.title)].sort((a, b) => a.localeCompare(b))
    );

    response = await fetch(`${baseUrl}/stats`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
        total: 5,
        completed: 1,
        pending: 4,
        remaining: 4
    });
});
