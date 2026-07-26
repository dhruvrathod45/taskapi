# Task API

A simple CRUD API built using Node.js and Express.

## Features

- Create Task
- Read Tasks
- Update Task
- Delete Task
- Swagger Documentation

## Installation

```bash
npm install
npm run dev
```

Server:

```
http://localhost:3000
```

Swagger:

```
http://localhost:3000/docs
```

## Endpoints

| Method | Endpoint | Description |
|---------|----------|-------------|
| GET | / | API Info |
| GET | /health | Health Check |
| GET | /tasks | Get all tasks |
| GET | /tasks/:id | Get one task |
| POST | /tasks | Create task |
| PUT | /tasks/:id | Update task |
| DELETE | /tasks/:id | Delete task |
