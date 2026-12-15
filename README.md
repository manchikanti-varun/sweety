# Sweety

A blood glucose tracking web application that lets diabetes patients record up to four glucose
readings per day and view daily and monthly reports.

> **Status: under development.** Project initialization (Part 0) and the backend foundation
> (Part 1: environment validation, logging, PostgreSQL pool, migrations, schema, error handling and
> health endpoints) are complete. Authentication, readings and reports are not implemented yet.

## Tech stack

- **Frontend:** React, Vite, TypeScript, Tailwind CSS v4, shadcn/ui, React Router, TanStack React
  Query, Axios, React Hook Form, Zod, Lucide React, Recharts, Sonner, date-fns
- **Backend:** Node.js, Express 5, TypeScript, PostgreSQL (node-postgres), bcrypt, jsonwebtoken,
  cookie-parser, cors, helmet, express-rate-limit, dotenv, Zod, Pino
- **Testing:** Vitest, Supertest, React Testing Library, jest-dom, user-event, jsdom
- **Tooling:** pnpm workspaces, ESLint, Prettier, tsx

## Repository structure

```
sweety/
├── client/    # React + Vite frontend (@sweety/client)
├── server/    # Express API (@sweety/server), database/ holds future migrations and seeds
├── docs/      # Documentation and screenshots
└── package.json, pnpm-workspace.yaml, eslint.config.js, .prettierrc, ...
```

## Prerequisites

- Node.js 22.12+ (an LTS release; `.nvmrc` pins 26)
- pnpm 10+ (the repo pins `pnpm@12.21.0` via `packageManager`)
- PostgreSQL 14+ (see [docs/database.md](docs/database.md) for setup)

## Installation

```bash
pnpm install
```

## Environment setup

```bash
cp client/.env.example client/.env
cp server/.env.example server/.env
```

Set `DATABASE_URL` and replace placeholder values (such as `JWT_SECRET`, at least 32 characters) in `server/.env`. Real `.env` files are
git-ignored. The API defaults to port **5001** because macOS uses port 5000 for AirPlay Receiver.

## Database

```bash
createdb sweety
pnpm --filter @sweety/server db:migrate   # apply migrations
pnpm --filter @sweety/server db:status    # show applied and pending migrations
```

Setup details, the schema and migration rules are in [docs/database.md](docs/database.md).

## API

| Method | Path                | Description                                          |
| ------ | ------------------- | ---------------------------------------------------- |
| GET    | `/api/health`       | Liveness check, does not use the database            |
| GET    | `/api/health/ready` | Readiness check, returns 503 if the database is down |

Errors use one shape: `{ "success": false, "error": { "code", "message", "details"? } }`. The
server refuses to start when required environment variables are missing or invalid.

## Development

| Command             | Description                           |
| ------------------- | ------------------------------------- |
| `pnpm dev`          | Start frontend and backend            |
| `pnpm dev:client`   | Frontend only (http://localhost:5173) |
| `pnpm dev:server`   | Backend only (http://localhost:5001)  |
| `pnpm lint`         | Run ESLint                            |
| `pnpm lint:fix`     | Fix ESLint issues                     |
| `pnpm format`       | Format with Prettier                  |
| `pnpm format:check` | Check formatting                      |
| `pnpm typecheck`    | Type-check both workspaces            |

## Build

```bash
pnpm build          # client and server
pnpm build:client
pnpm build:server
pnpm start          # run the compiled backend
```

## Testing

```bash
pnpm test           # all tests
pnpm test:client
pnpm test:server
```
