require("dotenv").config();
const crypto = require("crypto");
const { Client } = require("pg");

function getBaseConnectionUrl() {
    const rawUrl = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;
    if (!rawUrl) {
        throw new Error("DATABASE_URL or TEST_DATABASE_URL must be set to run PostgreSQL tests");
    }
    return new URL(rawUrl);
}

async function createIsolatedTestDatabase(prefix = "task_api_test") {
    const baseUrl = getBaseConnectionUrl();
    const dbName = `${prefix}_${crypto.randomBytes(6).toString("hex")}`;

    const adminUrl = new URL(baseUrl.toString());
    adminUrl.pathname = "/postgres";

    const adminClient = new Client({ connectionString: adminUrl.toString() });
    await adminClient.connect();
    try {
        await adminClient.query(`CREATE DATABASE "${dbName}"`);
    } finally {
        await adminClient.end();
    }

    const testUrl = new URL(baseUrl.toString());
    testUrl.pathname = `/${dbName}`;

    return {
        dbName,
        connectionString: testUrl.toString(),
        async drop() {
            const cleanupClient = new Client({ connectionString: adminUrl.toString() });
            await cleanupClient.connect();
            try {
                await cleanupClient.query(
                    `SELECT pg_terminate_backend(pid)
                     FROM pg_stat_activity
                     WHERE datname = $1 AND pid <> pg_backend_pid()`,
                    [dbName]
                );
                await cleanupClient.query(`DROP DATABASE IF EXISTS "${dbName}"`);
            } finally {
                await cleanupClient.end();
            }
        }
    };
}

module.exports = {
    createIsolatedTestDatabase
};
