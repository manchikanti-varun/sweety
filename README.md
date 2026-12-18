# Sweety

A blood glucose tracking web application that lets diabetes patients record up to four glucose
readings per day and view daily and monthly reports.

> **Status:** all assignment features are implemented: authentication, reading management with
> validation, reading history with filters and pagination, daily, month-to-date and previous-month
> reports, interactive charts and CSV export. The README is finalised in Part 10.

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
  `Secure` in production (`COOKIE_SECURE` overrides this, for example for local Docker over http).
- Register and login are limited to 20 requests per IP per 15 minutes (`AUTH_RATE_LIMIT_MAX`).
  Behind a reverse proxy, set `TRUST_PROXY` to the number of proxies (1 for the Docker setup) so
  the limiter sees each client's address. The default 0 ignores `X-Forwarded-For` entirely.
- Browser requests that change data are rejected unless their `Origin` is `CLIENT_URL`.
- Protected routes use the `requireAuth` middleware and read the user from `req.user`, never from
  the request body or URL.

Required in `server/.env`: `DATABASE_URL`, `CLIENT_URL`, `JWT_SECRET` (32+ characters). Optional:
`JWT_EXPIRES_IN`, `BCRYPT_SALT_ROUNDS`, `COOKIE_SAME_SITE`, `COOKIE_SECURE`, `TRUST_PROXY`,
`AUTH_RATE_LIMIT_MAX`. See
`server/.env.example`.

## Readings API

All endpoints need a signed-in user and only ever touch that user's own readings. Responses are sent
with `Cache-Control: no-store`.

| Method | Path                | Description                                                   |
| ------ | ------------------- | ------------------------------------------------------------- |
| POST   | `/api/readings`     | Add a reading. 201                                            |
| GET    | `/api/readings`     | List your readings, newest date first, paginated and filtered |
| GET    | `/api/readings/:id` | One reading. 404 if missing or not yours                      |
| PUT    | `/api/readings/:id` | Replace date, time slot and value (all three required)        |
| DELETE | `/api/readings/:id` | Delete permanently. 404 if missing or not yours               |

```json
POST /api/readings
{ "date": "2026-10-15", "timeSlot": "AFTER_LUNCH", "value": 145 }

201
{ "success": true, "message": "Reading added successfully.",
  "data": { "reading": { "id": "…", "date": "2026-10-15", "timeSlot": "AFTER_LUNCH",
                         "value": 145, "createdAt": "…", "updatedAt": "…" } } }
```

**Time slots:** `FASTING` (Morning (fasting)), `AFTER_BREAKFAST`, `AFTER_LUNCH`, `AFTER_DINNER`.

**Rules (enforced by the API and, for the last three, by the database):**

- `value` is a JSON integer from 40 to 600. Strings, decimals and `null` are rejected, never rounded.
- `date` is a real calendar date as `YYYY-MM-DD` and cannot be in the future. "Today" is decided in
  `APP_TIMEZONE` (default `Asia/Kolkata`).
- One reading per time slot per day, at most four per day.
- Unknown fields (`userId`, `id`, `createdAt`, ...) are rejected.

**List parameters** for `GET /api/readings` (all optional): `page` (default 1), `limit` (default 20,
max 100), `date`, `startDate` and `endDate` (inclusive, not combinable with `date`), `timeSlot`.
The response has `data.readings` and `data.pagination`
(`page, limit, total, totalPages, hasNextPage, hasPreviousPage`). An empty history is `200` with an
empty array.

**Errors** use `{ "success": false, "error": { "code", "message", "details"? } }`:

| Status | `code`                | Message                                                                                                                                                            |
| ------ | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 400    | `VALIDATION_ERROR`    | `details.issues` lists each field, e.g. `Date cannot be in the future.`, `Please enter a glucose value.`, `Value must be a whole number between 40 and 600 mg/dl.` |
| 401    | `UNAUTHORIZED`        | `Authentication required`                                                                                                                                          |
| 404    | `READING_NOT_FOUND`   | `Reading not found.`                                                                                                                                               |
| 409    | `READING_SLOT_EXISTS` | `You already have an After lunch reading for this date.`                                                                                                           |
| 409    | `DAILY_LIMIT_REACHED` | `You can add only 4 readings per day.`                                                                                                                             |

## Reports API

All report endpoints need a signed-in user, use only that user's readings, and send
`Cache-Control: no-store`. `date` is optional (`YYYY-MM-DD`, defaults to today in `APP_TIMEZONE`) and
follows the same rules as readings: a real calendar date, not in the future.

| Method | Path                   | Range for `date=2026-10-15`                            |
| ------ | ---------------------- | ------------------------------------------------------ |
| GET    | `/api/reports/daily`   | 2026-10-15 only, plus the day's readings               |
| GET    | `/api/reports/mtd`     | 2026-10-01 to 2026-10-15                               |
| GET    | `/api/reports/monthly` | The whole previous month: 2026-09-01 to 2026-09-30     |
| GET    | `/api/reports/trends`  | Daily points for `period=7d` (default), `30d` or `mtd` |

```json
GET /api/reports/mtd?date=2026-10-15
{ "success": true,
  "data": { "reportType": "MONTH_TO_DATE", "selectedDate": "2026-10-15",
            "startDate": "2026-10-01", "endDate": "2026-10-15",
            "summary": { "highest": 185, "lowest": 86, "average": 131.4, "count": 48 } } }
```

- `summary` is calculated in PostgreSQL over every individual reading in the inclusive range
  (`MAX`, `MIN`, `ROUND(AVG, 1)`, `COUNT`), not as an average of daily averages. All values are JSON
  numbers.
- The daily report also returns `readings` (`id`, `date`, `timeSlot`, `value`) in slot order.
- An empty period is `200` with `count: 0` and `null` for `highest`, `lowest` and `average`.
- `trends` returns `{ period, startDate, endDate, points }` with one point per calendar day in
  ascending order (`7d` is 7 days ending on `date`, `30d` is 30 days, `mtd` starts on the 1st). Days
  without readings have `count: 0` and `null` metrics; nothing is interpolated.

## Demo data

A seed script creates a fictional demo account with about two months of sample readings, so the
app can be explored straight away. Run it only when you want it; the API never seeds by itself.

```bash
pnpm db:migrate
pnpm db:seed        # local development (NODE_ENV=development, database on localhost)
pnpm dev
```

With Docker, after `docker compose --env-file .env.docker up --build`:

```bash
docker compose --env-file .env.docker run --rm -e ALLOW_DEMO_SEED=true migrate node dist/database/seed.js
```

| Field    | Default (override with)            |
| -------- | ---------------------------------- |
| Name     | `Aarav Sharma` (`DEMO_NAME`)       |
| Email    | `demo@example.com` (`DEMO_EMAIL`)  |
| Password | `SweetyDemo@123` (`DEMO_PASSWORD`) |

- **All data is fictional.** Values are generated from the date and slot, so every run produces the
  same numbers. The ranges used to generate them are not medical targets.
- **What you get:** the last 60 days plus the whole previous calendar month (more than 100 readings
  in that month), relative to today in `APP_TIMEZONE`. Today has 98, 124 and 158 (average 126.7, 3
  of 4, After dinner left empty), yesterday is complete, and the history mixes full, three-reading,
  two-reading and empty days. Nothing is created after today.
- **Running it again is safe.** The account is recognised by a fixed id plus its email. An existing
  demo account keeps its password, readings you edited are left alone, and only missing sample
  readings are added. Other users are never read or changed. Everything runs in one transaction,
  so a failure leaves nothing behind.
- **Production safety.** The password is public, so the script runs without asking only when
  `NODE_ENV=development` and `DATABASE_URL` points at `localhost`. Anywhere else, including Docker
  (which runs with `NODE_ENV=production`), it refuses unless that single run sets
  `ALLOW_DEMO_SEED=true`. Only do that for a disposable demo database. If an account that the seed
  did not create already uses the demo email, the script stops without changing it.

## Docker

Runs the whole app (PostgreSQL, the API and the web app) with Docker Compose.

```bash
cp .env.docker.example .env.docker      # then set POSTGRES_PASSWORD and JWT_SECRET
                                        # (generate each with: openssl rand -hex 32)
docker compose --env-file .env.docker up --build
```

Open **http://localhost:8080** (use `localhost`, not `127.0.0.1`: the API accepts changes only from
the configured origin). The `--env-file` flag keeps these settings separate from any other `.env`
file.

| Service   | What it does                                                                                                          |
| --------- | --------------------------------------------------------------------------------------------------------------------- |
| `db`      | PostgreSQL 17. Data is kept in the `db-data` volume. Not exposed outside Docker.                                      |
| `migrate` | Applies pending migrations once the database is healthy, then exits. Re-running it is safe.                           |
| `server`  | The compiled Express API on the internal network. Starts after migrations succeed.                                    |
| `client`  | Nginx on port 8080: serves the built React app and forwards `/api/*` to `server`, so the browser talks to one origin. |

```bash
docker compose --env-file .env.docker ps                 # service health
docker compose --env-file .env.docker logs -f server     # API logs
docker compose --env-file .env.docker down               # stop (keeps the data volume)
docker compose --env-file .env.docker down -v            # stop and delete all data
```

Local Docker uses plain http, so `.env.docker` sets `COOKIE_SECURE=false`. When serving over HTTPS,
set it to `true` and use your own strong secrets.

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
| `pnpm db:seed`      | Create the demo account and readings  |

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
