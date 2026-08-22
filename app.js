const express = require("express");

const app = express();
const swaggerUi = require("swagger-ui-express");
const swaggerDocument = require("./openapi.json");

const PORT = 3000;

app.use(express.json());

const { db, formatTask } = require("./db");

// Root
app.get("/", (req, res) => {
    res.json({
        name: "Task API",
        version: "1.0",
        endpoints: [
            "/tasks"
        ]
    });
});

// Health
app.get("/health", (req, res) => {
    res.json({
        status: "ok"
    });
});

// GET all tasks
app.get("/tasks", (req, res) => {
    const { search, done, sort } = req.query;
    let query = "SELECT * FROM tasks";
    const conditions = [];
    const params = [];

    if (search) {
        conditions.push("title LIKE ?");
        params.push(`%${search}%`);
    }

    if (done !== undefined) {
        conditions.push("done = ?");
        params.push(done === "true" || done === "1" ? 1 : 0);
    }

    if (conditions.length > 0) {
        query += " WHERE " + conditions.join(" AND ");
    }

    if (sort === "title" || sort === "asc") {
        query += " ORDER BY title ASC";
    } else if (sort === "desc") {
        query += " ORDER BY title DESC";
    } else {
        query += " ORDER BY id ASC";
    }

    const rows = db.prepare(query).all(...params);
    res.json(rows.map(formatTask));
});

// GET task by ID
app.get("/tasks/:id", (req, res) => {
    const id = Number(req.params.id);

    if (isNaN(id)) {
        return res.status(404).json({
            error: `Task ${req.params.id} not found`
        });
    }

    const row = db.prepare("SELECT * FROM tasks WHERE id = ?").get(id);

    if (!row) {
        return res.status(404).json({
            error: `Task ${id} not found`
        });
    }

    res.json(formatTask(row));
});

// CREATE task
app.post("/tasks", (req, res) => {
    const { title } = req.body || {};

    if (!title || typeof title !== "string" || title.trim() === "") {
        return res.status(400).json({
            error: "Title is required"
        });
    }

    const trimmedTitle = title.trim();
    const stmt = db.prepare("INSERT INTO tasks (title, done) VALUES (?, ?)");
    const info = stmt.run(trimmedTitle, 0);

    const newTask = {
        id: Number(info.lastInsertRowid),
        title: trimmedTitle,
        done: false
    };

    res.status(201).json(newTask);
});

// GET stats (computed via SQL aggregates)
app.get("/stats", (req, res) => {
    const totalRow = db.prepare("SELECT COUNT(*) AS total FROM tasks").get();
    const completedRow = db.prepare("SELECT COUNT(*) AS completed FROM tasks WHERE done = 1").get();
    const pendingRow = db.prepare("SELECT COUNT(*) AS pending FROM tasks WHERE done = 0").get();

    res.json({
        total: totalRow.total,
        completed: completedRow.completed,
        pending: pendingRow.pending
    });
});

// UPDATE task
app.put("/tasks/:id", (req, res) => {
    const id = Number(req.params.id);

    if (isNaN(id)) {
        return res.status(404).json({
            error: `Task ${req.params.id} not found`
        });
    }

    const existing = db.prepare("SELECT * FROM tasks WHERE id = ?").get(id);

    if (!existing) {
        return res.status(404).json({
            error: `Task ${id} not found`
        });
    }

    const { title, done } = req.body || {};

    if (title !== undefined) {
        if (typeof title !== "string" || title.trim() === "") {
            return res.status(400).json({
                error: "Title cannot be empty"
            });
        }
    }

    const updatedTitle = title !== undefined ? title.trim() : existing.title;
    const updatedDone = done !== undefined ? (done ? 1 : 0) : existing.done;

    db.prepare("UPDATE tasks SET title = ?, done = ? WHERE id = ?").run(updatedTitle, updatedDone, id);

    const updated = db.prepare("SELECT * FROM tasks WHERE id = ?").get(id);
    res.json(formatTask(updated));
});

// DELETE task
app.delete("/tasks/:id", (req, res) => {
    const id = Number(req.params.id);

    if (isNaN(id)) {
        return res.status(404).json({
            error: `Task ${req.params.id} not found`
        });
    }

    const stmt = db.prepare("DELETE FROM tasks WHERE id = ?");
    const info = stmt.run(id);

    if (info.changes === 0) {
        return res.status(404).json({
            error: `Task ${id} not found`
        });
    }

    res.status(204).send();
});

app.use("/docs", swaggerUi.serve, swaggerUi.setup(swaggerDocument));

if (require.main === module) {
    app.listen(PORT, () => {
        console.log(`Server running on http://localhost:${PORT}`);
    });
}

module.exports = app;