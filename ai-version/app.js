const express = require("express");
const {
    pool,
    initialize,
    listTasks,
    findTask,
    insertTask,
    modifyTask,
    removeTask
} = require("./db");

const app = express();
const PORT = Number(process.env.PORT) || 3002;

app.use(express.json());

function parseId(raw) {
    if (!/^\d+$/.test(raw)) return null;
    const value = Number(raw);
    return Number.isSafeInteger(value) && value > 0 ? value : null;
}

app.get("/health", async (req, res) => {
    try {
        await pool.query("SELECT 1");
        res.json({ status: "ok" });
    } catch {
        res.status(503).json({ status: "error" });
    }
});

app.get("/tasks", async (req, res) => {
    const tasks = await listTasks();
    res.json(tasks);
});

app.get("/tasks/:id", async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(404).json({ error: "Task not found" });

    const task = await findTask(id);
    if (!task) return res.status(404).json({ error: "Task not found" });
    res.json(task);
});

app.post("/tasks", async (req, res) => {
    if (!req.body || Array.isArray(req.body) || typeof req.body.title !== "string" || req.body.title.trim() === "") {
        return res.status(400).json({ error: "Title is required" });
    }
    const done = req.body.done === undefined ? false : req.body.done;
    if (typeof done !== "boolean") {
        return res.status(400).json({ error: "done must be a boolean" });
    }

    const created = await insertTask(req.body.title.trim(), done);
    res.status(201).json(created);
});

app.put("/tasks/:id", async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(404).json({ error: "Task not found" });
    if (!req.body || Array.isArray(req.body) || typeof req.body !== "object") {
        return res.status(400).json({ error: "Invalid request body" });
    }

    const { title, done } = req.body;
    if (title !== undefined && (typeof title !== "string" || title.trim() === "")) {
        return res.status(400).json({ error: "Title cannot be empty" });
    }
    if (done !== undefined && typeof done !== "boolean") {
        return res.status(400).json({ error: "done must be a boolean" });
    }

    const updated = await modifyTask(
        id,
        title === undefined ? undefined : title.trim(),
        done
    );
    if (!updated) return res.status(404).json({ error: "Task not found" });
    res.json(updated);
});

app.delete("/tasks/:id", async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(404).json({ error: "Task not found" });

    const removed = await removeTask(id);
    if (!removed) return res.status(404).json({ error: "Task not found" });
    res.status(204).send();
});

app.use((error, req, res, next) => {
    if (error instanceof SyntaxError && error.status === 400 && "body" in error) {
        return res.status(400).json({ error: "Invalid JSON body" });
    }
    console.error("AI version unhandled error:", error.message);
    res.status(500).json({ error: "Internal server error" });
});

if (require.main === module) {
    initialize()
        .then(() => {
            app.listen(PORT, () => {
                console.log(`AI Task API running on http://localhost:${PORT}`);
            });
        })
        .catch((error) => {
            console.error("AI Task API startup failed:", error.message);
            process.exit(1);
        });
}

module.exports = app;
