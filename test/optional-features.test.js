const test = require("node:test");
const assert = require("node:assert/strict");
const { createIsolatedTestDatabase } = require("./helpers/test-db");

let testDbHandle;
let app;
let dbModule;

test.before(async () => {
    testDbHandle = await createIsolatedTestDatabase("task_optional_test");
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

test("optional task search, completion filter, sort, and stats use PostgreSQL", async (t) => {
    await dbModule.pool.query(
        "INSERT INTO tasks (title, done) VALUES ($1, $2), ($3, $4)",
        ["Zebra milk", true, "Alpha task", false]
    );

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
