const express = require("express");
const Database = require("better-sqlite3");
const fs = require("fs");
const path = require("path");

const app = express();
const databasePath = process.env.AI_TASK_DB_PATH || path.join(__dirname, "tasks.db");
fs.mkdirSync(path.dirname(databasePath), { recursive: true });
const db = new Database(databasePath);
const port = process.env.PORT || 3001;

app.use(express.json());

db.exec(`
    CREATE TABLE IF NOT EXISTS tasks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        done INTEGER NOT NULL DEFAULT 0
    );
`);

const seed = db.transaction(() => {
    const insert = db.prepare("INSERT INTO tasks (title, done) VALUES (?, ?)");
    insert.run("Learn Express", 0);
    insert.run("Build CRUD API", 0);
    insert.run("Push to GitHub", 0);
});

if (db.prepare("SELECT COUNT(*) AS count FROM tasks").get().count === 0) {
    seed();
}

function rowToTask(row) {
    return { id: row.id, title: row.title, done: Boolean(row.done) };
}

app.get("/tasks", (req, res) => {
    const rows = db.prepare("SELECT * FROM tasks").all();
    res.json(rows.map(rowToTask));
});

app.get("/tasks/:id", (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) {
        return res.status(404).json({ error: "Task not found" });
    }

    const row = db.prepare("SELECT * FROM tasks WHERE id = ?").get(id);
    if (!row) return res.status(404).json({ error: "Task not found" });
    res.json(rowToTask(row));
});

app.post("/tasks", (req, res) => {
    if (!req.body || Array.isArray(req.body) ||
        typeof req.body.title !== "string" || req.body.title.trim() === "") {
        return res.status(400).json({ error: "Title is required" });
    }
    const result = db.prepare(
        "INSERT INTO tasks (title, done) VALUES (?, ?)"
    ).run(req.body.title.trim(), 0);
    const row = db.prepare("SELECT * FROM tasks WHERE id = ?")
        .get(Number(result.lastInsertRowid));
    res.status(201).json(rowToTask(row));
});

app.put("/tasks/:id", (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) {
        return res.status(404).json({ error: "Task not found" });
    }

    const current = db.prepare("SELECT * FROM tasks WHERE id = ?").get(id);
    if (!current) return res.status(404).json({ error: "Task not found" });
    if (!req.body || Array.isArray(req.body) || typeof req.body !== "object") {
        return res.status(400).json({ error: "Invalid request body" });
    }

    const title = req.body.title === undefined ? current.title : req.body.title;
    if (typeof title !== "string" || title.trim() === "") {
        return res.status(400).json({ error: "Title cannot be empty" });
    }

    let done = current.done;
    if (req.body.done !== undefined) {
        if (typeof req.body.done !== "boolean") {
            return res.status(400).json({ error: "done must be a boolean" });
        }
        done = req.body.done ? 1 : 0;
    }

    db.prepare("UPDATE tasks SET title = ?, done = ? WHERE id = ?")
        .run(title.trim(), done, id);
    const updated = db.prepare("SELECT * FROM tasks WHERE id = ?").get(id);
    res.json(rowToTask(updated));
});

app.delete("/tasks/:id", (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) {
        return res.status(404).json({ error: "Task not found" });
    }

    const result = db.prepare("DELETE FROM tasks WHERE id = ?").run(id);
    if (result.changes === 0) {
        return res.status(404).json({ error: "Task not found" });
    }
    res.status(204).send();
});

app.use((error, req, res, next) => {
    if (error instanceof SyntaxError && error.status === 400 && "body" in error) {
        return res.status(400).json({ error: "Invalid JSON body" });
    }

    console.error("Unhandled AI-version application error");
    res.status(500).json({ error: "Internal server error" });
});

app.locals.db = db;

if (require.main === module) {
    app.listen(port, () => {
        console.log(`AI Task API running on http://localhost:${port}`);
    });
}

module.exports = app;
