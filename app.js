const express = require("express");
const swaggerUi = require("swagger-ui-express");
const swaggerDocument = require("./openapi.json");
const {
    initDatabase,
    getTasks,
    getTaskById,
    getStats,
    checkHealth
} = require("./db");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

function taskNotFound(res) {
    return res.status(404).json({
        error: "Task not found"
    });
}

function parseTaskId(rawId) {
    if (!/^\d+$/.test(rawId)) {
        return null;
    }
    const id = Number(rawId);
    if (!Number.isSafeInteger(id) || id < 1) {
        return null;
    }
    return id;
}

app.get("/", (req, res) => {
    res.json({
        name: "Task API",
        version: "1.0",
        endpoints: ["/tasks", "/stats", "/health", "/docs"]
    });
});

app.get("/health", async (req, res) => {
    try {
        await checkHealth();
        res.json({ status: "ok", database: "ok" });
    } catch (error) {
        console.error("Database health check failed:", error.message);
        res.status(503).json({ status: "error", database: "unavailable" });
    }
});

app.get("/tasks", async (req, res) => {
    const { search, done, sort } = req.query;
    const filters = {};

    if (search !== undefined) {
        if (typeof search !== "string") {
            return res.status(400).json({ error: "search must be a string" });
        }
        filters.search = search;
    }

    if (done !== undefined) {
        if (!["true", "false", "1", "0"].includes(done)) {
            return res.status(400).json({
                error: "done must be true, false, 1, or 0"
            });
        }
        filters.done = done === "true" || done === "1";
    }

    if (sort !== undefined) {
        filters.sort = sort;
    }

    const tasks = await getTasks(filters);
    res.json(tasks);
});

app.get("/tasks/:id", async (req, res) => {
    const id = parseTaskId(req.params.id);
    if (id === null) {
        return taskNotFound(res);
    }

    const task = await getTaskById(id);
    if (!task) {
        return taskNotFound(res);
    }

    res.json(task);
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

app.get("/stats", async (req, res) => {
    const stats = await getStats();
    res.json(stats);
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
