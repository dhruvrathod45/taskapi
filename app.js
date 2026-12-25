const express = require("express");
const swaggerUi = require("swagger-ui-express");
const swaggerDocument = require("./openapi.json");
const { db, formatTask } = require("./db");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

function taskNotFound(res, id) {
    return res.status(404).json({
        error: `Task ${id} not found`
    });
}

app.get("/", (req, res) => {
    res.json({
        name: "Task API",
        version: "1.0",
        endpoints: ["/tasks"]
    });
});

app.get("/health", (req, res) => {
    res.json({ status: "ok" });
});

app.get("/tasks", (req, res) => {
    const { search, done, sort } = req.query;
    const conditions = [];
    const parameters = [];
    let query = "SELECT * FROM tasks";

    if (search !== undefined) {
        if (typeof search !== "string") {
            return res.status(400).json({ error: "search must be a string" });
        }
        if (search !== "") {
            conditions.push("title LIKE ?");
            parameters.push(`%${search}%`);
        }
    }

    if (done !== undefined) {
        if (!["true", "false", "1", "0"].includes(done)) {
            return res.status(400).json({
                error: "done must be true, false, 1, or 0"
            });
        }
        conditions.push("done = ?");
        parameters.push(done === "true" || done === "1" ? 1 : 0);
    }

    if (conditions.length > 0) {
        query += ` WHERE ${conditions.join(" AND ")}`;
    }

    if (sort === "title" || sort === "asc") {
        query += " ORDER BY title ASC";
    } else if (sort === "desc") {
        query += " ORDER BY title DESC";
    } else {
        query += " ORDER BY id ASC";
    }

    const rows = db.prepare(query).all(...parameters);
    res.json(rows.map(formatTask));
});

app.get("/tasks/:id", (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) {
        return taskNotFound(res, req.params.id);
    }

    const task = db.prepare("SELECT * FROM tasks WHERE id = ?").get(id);
    if (!task) {
        return taskNotFound(res, req.params.id);
    }

    res.json(formatTask(task));
});

app.post("/tasks", (req, res) => {
    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
        return res.status(400).json({ error: "Title is required" });
    }

    const { title } = req.body;
    if (typeof title !== "string" || title.trim() === "") {
        return res.status(400).json({ error: "Title is required" });
    }

    const result = db.prepare(
        "INSERT INTO tasks (title, done) VALUES (?, ?)"
    ).run(title.trim(), 0);

    const created = db.prepare(
        "SELECT * FROM tasks WHERE id = ?"
    ).get(Number(result.lastInsertRowid));

    res.status(201).json(formatTask(created));
});

app.put("/tasks/:id", (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) {
        return taskNotFound(res, req.params.id);
    }

    const task = db.prepare("SELECT * FROM tasks WHERE id = ?").get(id);
    if (!task) {
        return taskNotFound(res, req.params.id);
    }

    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
        return res.status(400).json({ error: "Invalid request body" });
    }

    const { title, done } = req.body;
    const updatedTitle = title === undefined ? task.title : title;
    let updatedDone = task.done;

    if (typeof updatedTitle !== "string" || updatedTitle.trim() === "") {
        return res.status(400).json({ error: "Title cannot be empty" });
    }

    if (done !== undefined) {
        if (typeof done !== "boolean") {
            return res.status(400).json({ error: "done must be a boolean" });
        }
        updatedDone = done ? 1 : 0;
    }

    db.prepare(
        "UPDATE tasks SET title = ?, done = ? WHERE id = ?"
    ).run(updatedTitle.trim(), updatedDone, id);

    const updated = db.prepare("SELECT * FROM tasks WHERE id = ?").get(id);
    res.json(formatTask(updated));
});

app.delete("/tasks/:id", (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) {
        return taskNotFound(res, req.params.id);
    }

    const result = db.prepare("DELETE FROM tasks WHERE id = ?").run(id);
    if (result.changes === 0) {
        return taskNotFound(res, req.params.id);
    }

    res.status(204).send();
});

app.get("/stats", (req, res) => {
    const total = db.prepare("SELECT COUNT(*) AS count FROM tasks").get().count;
    const completed = db.prepare(
        "SELECT COUNT(*) AS count FROM tasks WHERE done = 1"
    ).get().count;
    const pending = db.prepare(
        "SELECT COUNT(*) AS count FROM tasks WHERE done = 0"
    ).get().count;

    res.json({
        total,
        completed,
        pending,
        remaining: pending
    });
});

app.use("/docs", swaggerUi.serve, swaggerUi.setup(swaggerDocument));

app.use((error, req, res, next) => {
    if (error instanceof SyntaxError && error.status === 400 && "body" in error) {
        return res.status(400).json({ error: "Invalid JSON body" });
    }

    console.error("Unhandled application error");
    res.status(500).json({ error: "Internal server error" });
});

if (require.main === module) {
    app.listen(PORT, () => {
        console.log(`Server running on http://localhost:${PORT}`);
    });
}

module.exports = app;
