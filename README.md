# Sweety — Blood Glucose Tracker

Sweety is a full-stack web application for recording daily blood glucose readings and reviewing
historical trends. Users can record up to four readings per day, manage previous entries and view
daily and monthly reports.

Built with React, TypeScript, Express and PostgreSQL.

![Sweety dashboard](docs/screenshots/03-dashboard.png)

## Features

- Registration and login, with passwords hashed using bcrypt
- Session stored in an HTTP-only cookie (signed JWT)
- Each user sees and manages only their own readings
- Four fixed daily slots: Morning (fasting), After breakfast, After lunch, After dinner
- Validation on the client, the API and the database: whole numbers from 40 to 600 mg/dl, no future
  dates, one reading per slot per day
- Reading history with date range and time slot filters, and pagination
- Daily, month-to-date and previous calendar month reports (average, highest, lowest, count)
- **Bonus:** interactive glucose trend charts (last 7 days, last 30 days, month to date)
- **Bonus:** CSV export of the readings in a report's date range
- **Bonus:** Docker Compose setup (see [Docker Compose](#docker-compose))
- Responsive layout for desktop, tablet and mobile

## Tech stack

| Area           | Technologies                                                                          |
| -------------- | ------------------------------------------------------------------------------------- |
| Frontend       | React, TypeScript, Vite, Tailwind CSS, TanStack Query, React Hook Form, Zod, Recharts |
| Backend        | Node.js, Express, TypeScript                                                          |
| Database       | PostgreSQL with node-postgres (`pg`), plain SQL migrations                            |
| Authentication | bcrypt, JWT in HTTP-only cookies                                                      |
| Testing        | Vitest, Supertest, React Testing Library                                              |
| Development    | pnpm workspaces, ESLint, Prettier, Docker Compose                                     |

## Project structure

```
client/                      React frontend (@sweety/client)
server/                      Express API (@sweety/server)
server/database/migrations/  PostgreSQL migrations (plain SQL)
server/tests/                Backend unit and integration tests
docs/                        Database and API documentation, screenshots
```

## Getting started

### Prerequisites

- **Node.js 22.12 or newer.** `.nvmrc` pins Node 26, so `nvm use` picks that version.
- **pnpm 10 or newer.** The repository pins `pnpm@12.21.0` in the `packageManager` field of
  `package.json`. If pnpm is not installed: `npm install -g pnpm`.
- **PostgreSQL 14 or newer**, running locally or hosted (for example Neon).
- **Git.**

### Install

```bash
git clone https://github.com/manchikanti-varun/sweety.git
cd sweety
pnpm install
```

`pnpm-workspace.yaml` allows install scripts only for `bcrypt`, `esbuild` and the platform
binaries used by the test database, so no extra pnpm configuration is needed.

### Environment files

```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```

Before starting the API, edit `server/.env`:

1. Set `DATABASE_URL` to your database (see [Database setup](#database-setup)).
2. Replace `JWT_SECRET` with a random value of at least 32 characters:

   ```bash
   openssl rand -hex 32
   ```

The client file works as it is for local development. Real `.env` files are git-ignored.

## Database setup

Create a database:

```sql
CREATE DATABASE sweety;
```

(or run `createdb sweety` from a terminal). Then point `DATABASE_URL` in `server/.env` at it:

```
DATABASE_URL=postgresql://<user>:<password>@localhost:5432/sweety
```

- **Hosted PostgreSQL:** use the connection string from your provider, for example
  `postgresql://<user>:<password>@<host>.neon.tech/<db>?sslmode=verify-full`.
- **SSL:** local databases need none (`DATABASE_SSL=false`). For hosts that require TLS, set
  `DATABASE_SSL=true`; certificates are verified. An `sslmode=` in `DATABASE_URL` takes precedence.
- **Timezone:** `APP_TIMEZONE` (default `Asia/Kolkata`) decides which calendar day "today" is for
  new readings and reports.

Apply the migrations, then load the demo data. Migrations must run before seeding.

```bash
pnpm db:migrate     # apply pending migrations
pnpm db:status      # optional: list applied and pending migrations
pnpm db:seed        # create the demo account and sample readings
```

`pnpm db:seed` runs without extra flags only when `NODE_ENV=development` (the default in
`server/.env.example`) and `DATABASE_URL` points at `localhost`. For any other database it refuses
unless that run sets `ALLOW_DEMO_SEED=true`, which you should do only for a disposable demo
database, because the demo password is public.

Schema, constraints, indexes and migration rules are described in
[docs/database.md](docs/database.md).

## Environment variables

`server/.env` ([template](server/.env.example)):

| Variable                                   | Required | Default                           | Notes                                                           |
| ------------------------------------------ | -------- | --------------------------------- | --------------------------------------------------------------- |
| `DATABASE_URL`                             | yes      |                                   | PostgreSQL connection string                                    |
| `JWT_SECRET`                               | yes      |                                   | At least 32 characters. **Change the placeholder**              |
| `CLIENT_URL`                               | yes      |                                   | Browser origin allowed by CORS: `http://localhost:5173` locally |
| `PORT`                                     | no       | `5001`                            | API port (macOS uses 5000 for AirPlay)                          |
| `NODE_ENV`                                 | no       | `development`                     | `development`, `test` or `production`                           |
| `DATABASE_SSL`                             | no       | `false`                           | `true` for hosted databases that require TLS                    |
| `JWT_EXPIRES_IN`                           | no       | `1d`                              | Session and cookie lifetime, e.g. `30m`, `12h`, `1d`            |
| `COOKIE_SAME_SITE`                         | no       | `lax`                             | `lax`, `strict` or `none`                                       |
| `COOKIE_SECURE`                            | no       | `true` in production              | Send the cookie over HTTPS only                                 |
| `TRUST_PROXY`                              | no       | `0`                               | Number of reverse proxies in front of the API                   |
| `APP_TIMEZONE`                             | no       | `Asia/Kolkata`                    | IANA timezone that defines calendar days                        |
| `AUTH_RATE_LIMIT_MAX`                      | no       | `20`                              | Register/login requests per IP per 15 minutes                   |
| `BCRYPT_SALT_ROUNDS`                       | no       | `12`                              | 10 to 15                                                        |
| `LOG_LEVEL`                                | no       | `info`                            | Pino log level                                                  |
| `DEMO_NAME`, `DEMO_EMAIL`, `DEMO_PASSWORD` | no       | see [Demo account](#demo-account) | Override the seeded demo account                                |
| `ALLOW_DEMO_SEED`                          | no       | unset                             | Set to `true` for one seed run against a non-local database     |

`client/.env` ([template](client/.env.example)):

| Variable       | Default                     | Notes                                 |
| -------------- | --------------------------- | ------------------------------------- |
| `VITE_API_URL` | `http://localhost:5001/api` | API base URL. Never put secrets here. |

Docker settings are in [.env.docker.example](.env.docker.example).

## Running the application

```bash
pnpm dev            # client and server together
pnpm dev:client     # client only
pnpm dev:server     # server only
```

| Service   | URL                                    |
| --------- | -------------------------------------- |
| Frontend  | http://localhost:5173                  |
| API       | http://localhost:5001                  |
| Health    | http://localhost:5001/api/health       |
| Readiness | http://localhost:5001/api/health/ready |

The readiness endpoint returns 200 only when PostgreSQL is reachable.

Production build:

```bash
pnpm build          # type-checks and builds client/dist and server/dist
pnpm start          # runs the compiled API (server/dist/server.js) using server/.env
```

`pnpm start` runs the API only. The built frontend in `client/dist` is static and needs a web
server; the Docker setup serves it with Nginx.

The API endpoints are listed in [docs/api.md](docs/api.md).

## Demo account

After `pnpm db:seed`, sign in with:

| Field    | Value            |
| -------- | ---------------- |
| Name     | Aarav Sharma     |
| Email    | demo@example.com |
| Password | SweetyDemo@123   |

- All readings are fictional sample data, not medical targets.
- The seed covers the last 60 days plus the whole previous calendar month, relative to today in
  `APP_TIMEZONE`. Some days are complete, some partial and some empty.
- Today starts with three readings. The After dinner slot is left empty so you can try adding a
  reading.
- Running the seed again only adds missing sample readings. Readings you edited and the account
  password are kept. Sample readings you deleted are restored.

These credentials are public and meant only for a local or disposable demo database. There is no
hosted demo.

## Docker Compose

Docker Compose runs PostgreSQL, the API and the frontend together:

```bash
cp .env.docker.example .env.docker
# set POSTGRES_PASSWORD and JWT_SECRET in .env.docker (openssl rand -hex 32 for each)
docker compose --env-file .env.docker up --build -d
```

Open http://localhost:8080. Use `localhost`, not `127.0.0.1`, because the API accepts changes only
from the configured origin.

| Service   | Purpose                                                                      |
| --------- | ---------------------------------------------------------------------------- |
| `db`      | PostgreSQL 17. Data is kept in the `db-data` volume. Not exposed to the host |
| `migrate` | Applies pending migrations once the database is healthy, then exits          |
| `server`  | Compiled Express API. Starts after migrations succeed                        |
| `client`  | Nginx on port 8080. Serves the React build and forwards `/api/*` to the API  |

Load the demo data (optional):

```bash
docker compose --env-file .env.docker run --rm \
  -e ALLOW_DEMO_SEED=true migrate node dist/database/seed.js
```

Stop the containers. The database volume is kept, so data survives the next `up`:

```bash
docker compose --env-file .env.docker down
```

Local Docker serves plain http, so `.env.docker` sets `COOKIE_SECURE=false`.

> **Verification status:** Docker was not available on the development machine, so these
> containers have not been run. The same production build, Nginx configuration and migrations were
> checked outside Docker. The local PostgreSQL setup above is the tested way to run Sweety.

## Testing

```bash
pnpm test           # all tests
pnpm test:client    # frontend tests
pnpm test:server    # backend tests
pnpm lint
pnpm typecheck
pnpm format:check
pnpm build
```

The tests cover:

- Registration, login, logout and session handling (including expired sessions in the client)
- Reading validation, duplicate slots and the four-per-day limit
- Reading CRUD and ownership (users cannot read or change other users' readings)
- Report calculations and date boundaries (month starts and ends, leap years, timezones)
- Database constraints and migrations
- Frontend reading forms, dashboard and reports
- Demo seed behaviour and its safety checks

Backend integration tests start a temporary embedded PostgreSQL server (the `embedded-postgres`
dev dependency), so `pnpm test` does not need PostgreSQL installed and never touches the database
in `server/.env`. The suite has been run on macOS arm64 only. On Linux, PostgreSQL refuses to
start as `root`, so run the tests as a normal user. See
[docs/database.md](docs/database.md#embedded-test-database) for details.

## Screenshots

| Adding a reading                                           | Input validation                                                           |
| ---------------------------------------------------------- | -------------------------------------------------------------------------- |
| ![Add reading dialog](docs/screenshots/04-add-reading.png) | ![Validation error for a value of 650](docs/screenshots/05-validation.png) |

**Reading history filtered by date range and time slot**

![Reading history filtered to morning fasting readings](docs/screenshots/09-filtered-history.png)

**Previous month report with daily averages chart**

![Monthly report for November with chart](docs/screenshots/12-monthly-report.png)

**Mobile dashboard**

<img src="docs/screenshots/18-mobile-dashboard-full.png" alt="Mobile dashboard with summary, readings and trend chart" width="300">

<details>
<summary>More screenshots</summary>

**Login**

![Login page](docs/screenshots/01-login.png)

**Registration**

![Registration page](docs/screenshots/02-register.png)

**Editing a reading**

![Edit reading dialog](docs/screenshots/06-edit-reading.png)

**Delete confirmation**

![Delete reading confirmation](docs/screenshots/07-delete-confirmation.png)

**Reading history**

![Reading history with pagination](docs/screenshots/08-reading-history.png)

**Daily report**

![Daily report](docs/screenshots/10-daily-report.png)

**Month-to-date report**

![Month-to-date report with chart](docs/screenshots/11-month-to-date-report.png)

**Chart tooltip**

![Trend chart tooltip](docs/screenshots/13-chart-tooltip.png)

**Day with all four readings**

![Dashboard for a completed day](docs/screenshots/14-completed-day.png)

**Day without readings**

![Dashboard empty state](docs/screenshots/15-empty-state.png)

**Tablet dashboard**

<img src="docs/screenshots/22-tablet-dashboard.png" alt="Tablet dashboard" width="400">

**Mobile screens**

<img src="docs/screenshots/16-mobile-login.png" alt="Mobile login" width="240">
<img src="docs/screenshots/19-mobile-add-reading.png" alt="Mobile add reading" width="240">
<img src="docs/screenshots/20-mobile-history.png" alt="Mobile reading history" width="240">
<img src="docs/screenshots/21-mobile-reports.png" alt="Mobile reports" width="240">

</details>

[View all screenshots](docs/screenshots/)

## Notes

### Assumptions

- Readings are in mg/dl and must be whole numbers from 40 to 600.
- Each user can record one reading per slot per day, so at most four per day.
- Calendar dates use `Asia/Kolkata` by default (`APP_TIMEZONE`). Future dates are rejected.
- The monthly report covers the whole previous calendar month, not the last 30 days.
- Averages are calculated across individual readings, not as an average of daily averages.
- Missing readings are excluded from averages. Days without readings appear as gaps in charts
  rather than zeros.
- Seed data is fictional and generated for demonstration only.

### What I'd improve with more time

- **Server-side session revocation.** Logout clears the cookie, but a copied JWT stays valid until
  it expires. A session table or token version per user would allow signing out everywhere.
- **Reminders for missing readings**, for example an optional daily email or browser notification
  when a slot is still empty in the evening.
- **Doctor access** that a patient explicitly grants and can revoke, with read-only reports.
- **End-to-end and cross-browser tests** (Playwright on Chromium, Firefox and WebKit), and running
  the test suite on Linux and Windows in CI.
- **Report caching** if data volume grows enough that the aggregate queries become slow. Today
  they run directly against indexed tables.
