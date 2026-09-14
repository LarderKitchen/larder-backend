# Larder Backend

Backend services for Larder, a weekly meal-kit shop. Everything runs from one container image using plain JavaScript (Node.js 22, ES modules).

## Running locally

Start Postgres 17, Redis 7, and the API with Docker Compose:

```bash
docker compose up --build
```

Load demo data into an empty database:

```bash
docker compose exec api node src/seed.js
```

Run the unit tests:

```bash
npm test
```

## Commands

All services share the same image and codebase:

| Command | Description |
| --- | --- |
| `node src/api.js` | Public HTTP API (default container command) |
| `node src/worker.js` | BullMQ queue consumer that authorizes payments and confirms orders |
| `node src/storefront.js` | Server-rendered shop pages |
| `node src/traffic.js` | Synthetic monitor sending periodic requests to the API |
| `node src/seed.js` | Runs migrations and loads demo data into an empty database |

## Environment variables

| Variable | Default | Used by | Description |
| --- | --- | --- | --- |
| `PORT` | `8080` | `api`, `storefront` | HTTP listen port |
| `DATABASE_URL` | — | `api`, `worker`, `seed` | PostgreSQL connection string (required) |
| `DB_POOL_MAX` | `10` | `api`, `worker`, `seed` | Maximum size of the `pg` connection pool |
| `REDIS_URL` | — | `api`, `worker` | Redis connection string (optional for `api`; if unset, orders stay in status `placed`) |
| `PAYMENTS_KEY` | — | `api` | API key for the payments provider (required by `api`) |
| `API_URL` | `http://localhost:8080` | `storefront` | Server-side base URL of the API |
| `PUBLIC_API_URL` | `API_URL` | `storefront` | Browser-facing base URL of the API |
| `TARGET_URL` | — | `traffic` | Target API base URL (required by `traffic`) |
| `RATE` | `5` | `traffic` | Requests per second sent by the traffic monitor |
