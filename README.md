# Sweety

A blood glucose tracking web application that lets diabetes patients record up to four glucose
readings per day and view daily and monthly reports.

> **Status: under development.** Project initialization (Part 0) and the backend foundation
> (Part 1: environment validation, logging, PostgreSQL pool, migrations, schema, error handling and
> health endpoints) and backend authentication (Part 2) are complete. Readings, reports and the
> frontend screens are not implemented yet.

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

The app connects to a persistent PostgreSQL server (local, Docker or hosted such as Neon) through
`DATABASE_URL` in `server/.env`. Set `DATABASE_SSL=true` for hosts that require TLS.

```bash
createdb sweety                # or create a database in Neon / Docker
pnpm db:migrate                # apply migrations
pnpm db:status                 # show applied and pending migrations
pnpm dev:server                # start the API
curl -i http://localhost:5001/api/health/ready   # 200 when PostgreSQL is reachable
```

Data rules enforced by the database:

- Glucose is a whole number from **40 to 600 mg/dL**.
- Each user can record one reading per time slot per day, at most four per day:
  `FASTING` (Morning (fasting)), `AFTER_BREAKFAST` (After breakfast), `AFTER_LUNCH` (After lunch),
  `AFTER_DINNER` (After dinner). The database stores them as 1 to 4.
- Emails are stored trimmed and lower case and are unique.

The schema, slot mapping, indexes, timestamps and migration rules are in
[docs/database.md](docs/database.md). Tests use a separate temporary embedded PostgreSQL and never
touch your development database.

## API

| Method | Path                | Description                                                               |
| ------ | ------------------- | ------------------------------------------------------------------------- |
| GET    | `/api/health`       | Liveness. Always 200 while Express runs, independent of the database      |
| GET    | `/api/health/ready` | Readiness. Runs `SELECT 1`: 200 if PostgreSQL answers, 503 if it does not |

Responses use `{ "success": true, "data": { ... } }`. Errors use
`{ "success": false, "error": { "code", "message", "details"? } }`. Health responses never include
connection details. The server refuses to start when required environment variables are missing or
invalid.

## Authentication

Users register with a name, email and password and stay signed in through a signed JWT stored in
an HTTP-only cookie (`sweety_token`). The browser sends it automatically, so the frontend must make
requests with credentials enabled (`withCredentials: true` in Axios).

| Method | Path                 | Auth | Description                                                         |
| ------ | -------------------- | ---- | ------------------------------------------------------------------- |
| POST   | `/api/auth/register` | no   | Create an account and sign in. 201, or 409 if the email exists      |
| POST   | `/api/auth/login`    | no   | Sign in. 401 `Invalid email or password` for any wrong credentials  |
| GET    | `/api/auth/me`       | yes  | Current user: `id`, `name`, `email`, `createdAt`. 401 if signed out |
| POST   | `/api/auth/logout`   | no   | Clear the cookie. Safe to call repeatedly                           |

- Passwords: 8 or more characters and at most 72 bytes (a bcrypt limit), hashed with bcrypt
  (12 rounds by default). Emails are trimmed and lower-cased.
- Sessions last one day by default (`JWT_EXPIRES_IN`). Cookies are `HttpOnly`, `SameSite=Lax` and
  `Secure` in production.
- Register and login are limited to 20 requests per IP per 15 minutes (`AUTH_RATE_LIMIT_MAX`).
  Behind a reverse proxy the limiter sees the proxy's address unless Express `trust proxy` is set.
- Browser requests that change data are rejected unless their `Origin` is `CLIENT_URL`.
- Protected routes use the `requireAuth` middleware and read the user from `req.user`, never from
  the request body or URL.

Required in `server/.env`: `DATABASE_URL`, `CLIENT_URL`, `JWT_SECRET` (32+ characters). Optional:
`JWT_EXPIRES_IN`, `BCRYPT_SALT_ROUNDS`, `COOKIE_SAME_SITE`, `AUTH_RATE_LIMIT_MAX`. See
`server/.env.example`.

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
| `pnpm db:migrate`   | Apply database migrations             |
| `pnpm db:status`    | Show migration status                 |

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
