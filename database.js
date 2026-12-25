const fs = require("fs");
const path = require("path");
const Database = require("better-sqlite3");

const databasePath = process.env.TASK_DB_PATH
    ? path.resolve(process.env.TASK_DB_PATH)
    : path.join(__dirname, "database", "tasks.db");
const databaseDirectory = path.dirname(databasePath);

fs.mkdirSync(databaseDirectory, { recursive: true });

const db = new Database(databasePath);
db.pragma("journal_mode = WAL");

db.exec(`
    CREATE TABLE IF NOT EXISTS tasks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        done INTEGER NOT NULL DEFAULT 0
    );
`);

const seedTasks = db.transaction(() => {
    const insert = db.prepare(
        "INSERT INTO tasks (title, done) VALUES (?, ?)"
    );

    insert.run("Learn Express", 0);
    insert.run("Build CRUD API", 0);
    insert.run("Push to GitHub", 0);
});

const seedCount = db.prepare("SELECT COUNT(*) AS count FROM tasks").get();
if (seedCount.count === 0) {
    seedTasks();
}

function toTask(row) {
    return {
        id: row.id,
        title: row.title,
        done: Boolean(row.done)
    };
}

module.exports = {
    db,
    databasePath,
    toTask
};
