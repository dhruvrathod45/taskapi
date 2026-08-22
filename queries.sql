-- Stage 4: SQL Exploration Queries
-- These queries can be executed directly in DB Browser for SQLite or any SQLite client.

-- 1. List every task in the database
SELECT * FROM tasks;

-- 2. Select only completed tasks
SELECT * FROM tasks WHERE done = 1;

-- 3. Select pending (uncompleted) tasks
SELECT * FROM tasks WHERE done = 0;

-- 4. Count total number of tasks
SELECT COUNT(*) AS total_tasks FROM tasks;

-- 5. Mark all tasks as completed
UPDATE tasks SET done = 1;

-- 6. Mark a specific task as completed (parameterized in app as: WHERE id = ?)
UPDATE tasks SET done = 1 WHERE id = 1;

-- 7. Delete all completed tasks
DELETE FROM tasks WHERE done = 1;
