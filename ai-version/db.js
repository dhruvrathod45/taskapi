require("dotenv").config();
const { Pool } = require("pg");

const pool = new Pool({
    connectionString: process.env.DATABASE_URL
});

async function initialize() {
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        await client.query(`
            CREATE TABLE IF NOT EXISTS tasks (
                id SERIAL PRIMARY KEY,
                title TEXT NOT NULL,
                done BOOLEAN NOT NULL DEFAULT FALSE
            )
        `);

        const countResult = await client.query("SELECT COUNT(*)::int AS count FROM tasks");
        if (countResult.rows[0].count === 0) {
            await client.query(
                `INSERT INTO tasks (title, done) VALUES
                 ($1, $2),
                 ($3, $4),
                 ($5, $6)`,
                ["Learn Express", false, "Build CRUD API", false, "Push to GitHub", false]
            );
        }
        await client.query("COMMIT");
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
}

async function listTasks() {
    const result = await pool.query("SELECT id, title, done FROM tasks ORDER BY id ASC");
    return result.rows;
}

async function findTask(id) {
    const result = await pool.query("SELECT id, title, done FROM tasks WHERE id = $1", [id]);
    return result.rows[0] || null;
}

async function insertTask(title, done = false) {
    const result = await pool.query(
        "INSERT INTO tasks (title, done) VALUES ($1, $2) RETURNING id, title, done",
        [title, done]
    );
    return result.rows[0];
}

async function modifyTask(id, title, done) {
    const result = await pool.query(
        `UPDATE tasks
         SET title = COALESCE($1, title),
             done = COALESCE($2, done)
         WHERE id = $3
         RETURNING id, title, done`,
        [title ?? null, done ?? null, id]
    );
    return result.rows[0] || null;
}

async function removeTask(id) {
    const result = await pool.query("DELETE FROM tasks WHERE id = $1 RETURNING id", [id]);
    return result.rowCount > 0;
}

module.exports = {
    pool,
    initialize,
    listTasks,
    findTask,
    insertTask,
    modifyTask,
    removeTask
};

