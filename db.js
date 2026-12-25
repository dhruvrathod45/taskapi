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

async function checkHealth() {
    await pool.query("SELECT 1");
}

async function closeDatabase() {
    await pool.end();
}

module.exports = {
    pool,
    initDatabase,
    checkHealth,
    closeDatabase
};
