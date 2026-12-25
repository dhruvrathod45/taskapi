const fs = require("fs");
const Database = require("better-sqlite3");
const path = require("path");

const DB_FILE = process.env.DB_PATH || path.join(__dirname, "database", "tasks.db");

function createDbConnection(dbPath = DB_FILE) {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    const db = new Database(dbPath);

    // Enable WAL mode for better concurrency and performance
    db.pragma("journal_mode = WAL");

    // Create table if missing
    db.exec(`
        CREATE TABLE IF NOT EXISTS tasks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            done INTEGER NOT NULL DEFAULT 0
        )
    `);

    // Seed 3 example tasks only if the table is empty
    const countRow = db.prepare("SELECT COUNT(*) AS count FROM tasks").get();
    if (countRow.count === 0) {
        const insertSeed = db.prepare("INSERT INTO tasks (title, done) VALUES (?, ?)");
        const seedTransaction = db.transaction((tasksToSeed) => {
            for (const task of tasksToSeed) {
                insertSeed.run(task.title, task.done ? 1 : 0);
            }
        });

        seedTransaction([
            { title: "Learn Express", done: 0 },
            { title: "Build CRUD API", done: 0 },
            { title: "Push to GitHub", done: 0 }
        ]);
        console.log("Database seeded with 3 example tasks.");
    }

    return db;
}

const db = createDbConnection();

// Format database row into standard API task shape (mapping done 0/1 to boolean)
function formatTask(row) {
    if (!row) return null;
    return {
        id: row.id,
        title: row.title,
        done: Boolean(row.done)
    };
}

module.exports = {
    db,
    createDbConnection,
    formatTask
};
