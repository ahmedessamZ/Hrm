# Quickstart: M01 — Project Setup

**Date**: 2026-04-09

---

## Prerequisites

- Node.js 20+ — check with `node --version`
- pnpm 9+ — install with `npm install -g pnpm`
- **PostgreSQL 16** running locally (DBngin, Postgres.app, Homebrew, or any PostgreSQL install)
- A database GUI to browse data (TablePlus, Postico, or similar)

---

## First-time setup

### 1. Start PostgreSQL

Start your local PostgreSQL server on port 5432.

### 2. Install pnpm (if not installed)

```bash
npm install -g pnpm
```

### 3. Install all dependencies

```bash
pnpm install
```

### 4. Set up the API environment file

The environment file lives at `apps/api/.env` (not the repo root).

`apps/api/.env` should contain:

```bash
NODE_ENV=development
API_PORT=3001
API_PREFIX=api/v1

# Replace YOUR_POSTGRES_USER with your local PostgreSQL username
DATABASE_URL=postgresql://YOUR_POSTGRES_USER@127.0.0.1:5432/postgres

REDIS_HOST=localhost
REDIS_PORT=6379
```

> **Which database to use?** The default `postgres` database works fine for development.
> You can create a dedicated `hrm_dev` database via your GUI tool if preferred.

### 5. Run database migrations

```bash
pnpm --filter @hrm/api exec prisma migrate dev --name init --skip-generate
```

Expected output: `Already in sync` or migration applied successfully.

### 6. Start dev servers

```bash
pnpm dev
```

---

## Verify it works

```bash
# API health check
curl http://localhost:3001/api/v1/health
# Expected: { "status": true, "message": "OK", "data": { "uptime": ..., "timestamp": "..." } }

# Web placeholder
open http://localhost:3000
```

---

## Daily workflow

```bash
# 1. Start your local PostgreSQL server
# 2. Start dev servers
pnpm dev
```

---

## Common commands

| Command | Description |
|---------|-------------|
| `pnpm dev` | Start API (:3001) + web (:3000) concurrently |
| `pnpm build` | Build all packages and apps |
| `pnpm lint` | Lint all apps and packages |
| `pnpm test` | Run all unit tests |
| `pnpm --filter @hrm/api exec prisma migrate dev` | Apply Prisma migrations |
| `pnpm --filter @hrm/api exec prisma studio` | Open Prisma Studio at :5555 |

---

## Run a single app

```bash
# API only
pnpm --filter @hrm/api dev

# Web only
pnpm --filter @hrm/web dev
```

---

## Connect to the database (GUI)

| Field | Value |
|-------|-------|
| Host | `127.0.0.1` |
| Port | `5432` |
| User | your local PostgreSQL username |
| Password | *(leave empty if not set)* |
| Database | `postgres` |

---

## Environment variables (`apps/api/.env`)

| Variable | Default | Required |
|----------|---------|----------|
| `NODE_ENV` | `development` | No |
| `API_PORT` | `3001` | No |
| `API_PREFIX` | `api/v1` | No |
| `DATABASE_URL` | — | **Yes** — app crashes on startup if missing |
| `REDIS_HOST` | `localhost` | No |
| `REDIS_PORT` | `6379` | No |

> **Note**: env file is at `apps/api/.env`, not the repo root.
> Prisma and NestJS both read from the app directory.
