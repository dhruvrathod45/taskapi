require("dotenv").config();
const { Pool } = require("pg");

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
    throw new Error("DATABASE_URL environment variable is required");
}

const pool = new Pool({
    connectionString
});

pool.on("error", (error) => {
    console.error("Unexpected PostgreSQL pool error:", error.message);
});

const SEED_TASKS = [
    { title: "Learn Express", done: false },
    { title: "Build CRUD API", done: false },
    { title: "Push to GitHub", done: false }
];

const SEED_LOCK_KEY = 4203001;

async function initDatabase() {
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        await client.query("SELECT pg_advisory_xact_lock($1)", [SEED_LOCK_KEY]);

        await client.query(`
            CREATE TABLE IF NOT EXISTS tasks (
                id SERIAL PRIMARY KEY,
                title TEXT NOT NULL,
                done BOOLEAN NOT NULL DEFAULT FALSE
            )
        `);

        const { rows } = await client.query("SELECT COUNT(*)::int AS count FROM tasks");
        if (rows[0].count === 0) {
            for (const task of SEED_TASKS) {
                await client.query(
                    "INSERT INTO tasks (title, done) VALUES ($1, $2)",
                    [task.title, task.done]
                );
            }
            console.log("Database seeded with 3 example tasks.");
        }

        await client.query("COMMIT");
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
}

async function getTasks({ search, done, sort } = {}) {
    const conditions = [];
    const parameters = [];
    let query = "SELECT id, title, done FROM tasks";

    if (search !== undefined && search !== "") {
        parameters.push(`%${search}%`);
        conditions.push(`title ILIKE $${parameters.length}`);
    }

    if (done !== undefined) {
        parameters.push(done);
        conditions.push(`done = $${parameters.length}`);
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

    const { rows } = await pool.query(query, parameters);
    return rows;
}

async function getTaskById(id) {
    const { rows } = await pool.query(
        "SELECT id, title, done FROM tasks WHERE id = $1",
        [id]
    );
    return rows[0] || null;
}

async function createTask({ title, done = false }) {
    const { rows } = await pool.query(
        "INSERT INTO tasks (title, done) VALUES ($1, $2) RETURNING id, title, done",
        [title, done]
    );
    return rows[0];
}

async function updateTask(id, { title, done }) {
    const { rows } = await pool.query(
        "UPDATE tasks SET title = $1, done = $2 WHERE id = $3 RETURNING id, title, done",
        [title, done, id]
    );
    return rows[0] || null;
}

async function deleteTask(id) {
    const { rowCount } = await pool.query(
        "DELETE FROM tasks WHERE id = $1 RETURNING id",
        [id]
    );
    return rowCount > 0;
}

async function getStats() {
    const { rows } = await pool.query(`
        SELECT
            COUNT(*)::int AS total,
            COUNT(*) FILTER (WHERE done = TRUE)::int AS completed,
            COUNT(*) FILTER (WHERE done = FALSE)::int AS pending
        FROM tasks
    `);
    const stats = rows[0];
    return {
        total: stats.total,
        completed: stats.completed,
        pending: stats.pending,
        remaining: stats.pending
    };
}

async function checkHealth() {
    await pool.query("SELECT 1");
}

async function closeDatabase() {
    await pool.end();
}

module.exports = {
    pool,
    initDatabase,
    getTasks,
    getTaskById,
    createTask,
    updateTask,
    deleteTask,
    getStats,
    checkHealth,
    closeDatabase
};
