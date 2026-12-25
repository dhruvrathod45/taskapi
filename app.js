const express = require("express");
const swaggerUi = require("swagger-ui-express");
const swaggerDocument = require("./openapi.json");
const {
    initDatabase,
    getTasks,
    getTaskById,
    createTask,
    updateTask,
    deleteTask,
    getStats,
    checkHealth,
    closeDatabase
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

app.post("/tasks", async (req, res) => {
    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
        return res.status(400).json({ error: "Title is required" });
    }

    const { title, done = false } = req.body;
    if (typeof title !== "string" || title.trim() === "") {
        return res.status(400).json({ error: "Title is required" });
    }

    if (typeof done !== "boolean") {
        return res.status(400).json({ error: "done must be a boolean" });
    }

    const created = await createTask({ title: title.trim(), done });
    res.status(201).json(created);
});

app.put("/tasks/:id", async (req, res) => {
    const id = parseTaskId(req.params.id);
    if (id === null) {
        return taskNotFound(res);
    }

    const task = await getTaskById(id);
    if (!task) {
        return taskNotFound(res);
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
        updatedDone = done;
    }

    const updated = await updateTask(id, {
        title: updatedTitle.trim(),
        done: updatedDone
    });
    if (!updated) {
        return taskNotFound(res);
    }

    res.json(updated);
});

app.delete("/tasks/:id", async (req, res) => {
    const id = parseTaskId(req.params.id);
    if (id === null) {
        return taskNotFound(res);
    }

    const deleted = await deleteTask(id);
    if (!deleted) {
        return taskNotFound(res);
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

async function start() {
    await initDatabase();
    const server = app.listen(PORT, () => {
        console.log(`Server running on http://localhost:${PORT}`);
    });

    const shutdown = async () => {
        server.close(async () => {
            await closeDatabase();
            process.exit(0);
        });
    };

    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
}

if (require.main === module) {
    start().catch((error) => {
        console.error("Failed to start server:", error.message);
        process.exit(1);
    });
}

module.exports = app;
