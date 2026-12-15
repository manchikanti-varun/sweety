# Database architecture

Sweety stores its data in PostgreSQL 14 or newer (`gen_random_uuid()` is built in from 13). The
test suite runs against PostgreSQL 18. The API talks to PostgreSQL through `node-postgres` using
one connection pool.

## Persistent development database

The application always connects to the server named by `DATABASE_URL`. The embedded PostgreSQL
used by the tests is **not** used by the application (see [Embedded test database](#embedded-test-database)).

Any PostgreSQL 14+ server works: a local installation, a Docker container, or a hosted service
such as Neon.

1. **Create a database.** Local example on macOS with Homebrew:

   ```bash
   brew install postgresql@17
   brew services start postgresql@17
   createdb sweety
   ```

   For Neon, create a project and copy its connection string from the dashboard. For Docker,
   start any `postgres` container and publish port 5432.

2. **Configure `DATABASE_URL`** in `server/.env` (copy `server/.env.example`; `.env` files are
   git-ignored, never commit one):

   ```bash
   cp server/.env.example server/.env
   ```

   | Provider | `DATABASE_URL`                                                             |
   | -------- | -------------------------------------------------------------------------- |
   | Local    | `postgresql://<user>:<password>@localhost:5432/sweety`                     |
   | Docker   | `postgresql://<user>:<password>@localhost:5432/sweety`                     |
   | Neon     | `postgresql://<user>:<password>@<host>.neon.tech/<db>?sslmode=verify-full` |

   `server/.env` is found no matter which directory you start a command from. Real environment
   variables override the file.

3. **Configure SSL.**
   - Local and Docker databases normally need no SSL: leave `DATABASE_SSL=false`.
   - Hosted databases that require TLS: set `DATABASE_SSL=true`. Certificates are verified.
   - An `sslmode=...` parameter inside `DATABASE_URL` takes precedence over `DATABASE_SSL`. Use
     `sslmode=verify-full`. `sslmode=require` works today but `pg` prints a deprecation warning
     because its meaning changes in the next major version.

4. **Apply migrations** (from the repository root, or from `server/`):

   ```bash
   pnpm db:migrate
   ```

5. **Check migration status:**

   ```bash
   pnpm db:status      # prints "applied" or "pending" for each migration file
   ```

6. **Start the development server** and **verify readiness:**

   ```bash
   pnpm dev:server                          # http://localhost:5001
   curl -i http://localhost:5001/api/health/ready
   ```

   `200` with `"database": "up"` means the API can reach PostgreSQL.

The root commands delegate to the `@sweety/server` workspace (`pnpm --filter`), so there is one
implementation of the migration runner.

## Connection pool

`server/src/config/database.ts` exports one `pg.Pool` (max 10 connections, 30 s idle timeout, 5 s
connection timeout). Errors on idle clients are logged instead of crashing the process. The pool
recovers on its own when PostgreSQL restarts, and is closed on `SIGINT` and `SIGTERM`.

## Health endpoints

Both responses use the standard `{ "success", "data" }` envelope. They never include the
connection string, host, database name, credentials or driver error text.

| Endpoint                | Purpose   | Checks                           | Success                                                                   | Failure                                                                     |
| ----------------------- | --------- | -------------------------------- | ------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `GET /api/health`       | Liveness  | Express is running only          | `200 { success: true, data: { status: "ok", uptimeSeconds, timestamp } }` | none (does not use the database)                                            |
| `GET /api/health/ready` | Readiness | Runs `SELECT 1` through the pool | `200 { success: true, data: { status: "ready", database: "up" } }`        | `503 { success: false, data: { status: "unavailable", database: "down" } }` |

## Migrations

SQL files in `server/database/migrations/`, named `NNNN_description.sql`, applied in order by
`server/src/database/migrator.ts`.

- Applied migrations are recorded in `schema_migrations` with a SHA-256 checksum.
- Each migration runs in its own transaction. A failure rolls that migration back and stops.
- An advisory lock prevents two processes from migrating at once. Re-running is safe.
- Editing an applied migration is refused. Add a new migration instead.
- Migrations are forward-only; there are no down scripts.
- A migration that would change the meaning of existing data must check for conflicting rows first
  and abort with instructions. It must never delete or rewrite user data silently.

| Migration                                | Purpose                                                                         |
| ---------------------------------------- | ------------------------------------------------------------------------------- |
| `0001_create_users.sql`                  | `users` table, shared `set_updated_at()` trigger function                       |
| `0002_create_readings.sql`               | `readings` table (glucose range initially 20 to 600, later corrected)           |
| `0003_enforce_glucose_range_40_600.sql`  | Corrects the glucose range to 40 to 600. Aborts if existing rows are outside it |
| `0004_harden_users_text_constraints.sql` | Rejects any whitespace in emails and names made only of whitespace              |

`0001` and `0002` were already applied in Part 1 and are unchanged. Tests pin their checksums.

### If `0003` refuses to run

`0003` aborts when `readings` contains values below 40 or above 600. Nothing is changed. Review
the rows, correct or remove them deliberately, and run `pnpm db:migrate` again:

```sql
SELECT id, user_id, reading_date, slot, glucose_mg_dl
FROM readings WHERE glucose_mg_dl < 40 OR glucose_mg_dl > 600;
```

`0004` fails the same way if an existing email contains whitespace or a name is only whitespace.

## Schema

### `users`

| Column          | Type          | Notes                                                         |
| --------------- | ------------- | ------------------------------------------------------------- |
| `id`            | `uuid`        | Primary key, `gen_random_uuid()`                              |
| `name`          | `text`        | Required, 1 to 100 characters, at least one visible character |
| `email`         | `text`        | Required, unique, trimmed and lower case, no whitespace       |
| `password_hash` | `text`        | Required and non-empty. Only bcrypt hashes are stored         |
| `created_at`    | `timestamptz` | Defaults to `now()`                                           |
| `updated_at`    | `timestamptz` | Maintained by trigger                                         |

### `readings`

| Column          | Type          | Notes                                                       |
| --------------- | ------------- | ----------------------------------------------------------- |
| `id`            | `uuid`        | Primary key                                                 |
| `user_id`       | `uuid`        | Foreign key to `users(id)`, `ON DELETE CASCADE`             |
| `reading_date`  | `date`        | Calendar day in `APP_TIMEZONE`                              |
| `slot`          | `smallint`    | 1 to 4, see [Time slots](#time-slots)                       |
| `glucose_mg_dl` | `smallint`    | Whole number from **40 to 600** mg/dL                       |
| `notes`         | `text`        | Optional internal column, see [Notes column](#notes-column) |
| `created_at`    | `timestamptz` | Defaults to `now()`                                         |
| `updated_at`    | `timestamptz` | Maintained by trigger                                       |

### Glucose range

Constraint `readings_glucose_range`: `CHECK (glucose_mg_dl BETWEEN 40 AND 600)`, on a `NOT NULL`
`SMALLINT` column. Values 40, 41, 599 and 600 are accepted. 20, 30, 39, 601 and NULL are rejected.
The same limits are exported as `GLUCOSE_MIN_MG_DL` and `GLUCOSE_MAX_MG_DL` in
`server/src/constants/readings.ts`.

> **Part 3 requirement:** `SMALLINT` guarantees whole numbers in storage, but PostgreSQL rounds a
> decimal that is bound to it (99.6 becomes 100) instead of rejecting it. The reading API must
> validate that the glucose value is an integer in 40 to 600 **before** executing SQL, so decimal
> input is answered with a validation error rather than being silently rounded.

### Time slots

A user records at most four readings per day, one per slot. The database stores the number. The
public API will use the string identifier. Use the constants in
`server/src/constants/readings.ts` (`READING_SLOT_NUMBERS`, `READING_SLOT_LABELS`,
`slotCodeToNumber`, `slotNumberToCode`, `slotLabel`) instead of writing numbers inline.

| Database `slot` | API identifier    | Display label     |
| --------------- | ----------------- | ----------------- |
| 1               | `FASTING`         | Morning (fasting) |
| 2               | `AFTER_BREAKFAST` | After breakfast   |
| 3               | `AFTER_LUNCH`     | After lunch       |
| 4               | `AFTER_DINNER`    | After dinner      |

### Notes column

`readings.notes` is not part of the assignment. It is kept as an optional, nullable internal
column (at most 500 characters) to avoid a destructive migration. It is not a required field of any
request and no notes feature exists.

## Integrity guarantees

Enforced by PostgreSQL itself, so they hold for every code path and under concurrency:

- Names are non-empty (at least one non-whitespace character, at most 100 characters).
- Emails are non-empty, at most 254 characters, stored trimmed and in lower case, contain no
  whitespace, and are unique. Because only the normalized form can be stored, a plain `UNIQUE`
  constraint is case-insensitive: `varun@example.com`, `VARUN@example.com`,
  `Varun@Example.com`, `' varun@example.com'` and `'\tvarun@example.com'` cannot coexist. The
  application normalizes input before inserting (Part 2); a non-normalized value is rejected, not
  silently stored.
- Password hashes are non-null and non-empty.
- Glucose is a non-null whole number from 40 to 600.
- Slot is a non-null number from 1 to 4.
- `UNIQUE (user_id, reading_date, slot)` allows at most one reading per slot per user per day, so
  at most four per day. Twelve simultaneous inserts of the same slot produce exactly one row.
- Deleting a user deletes that user's readings.

## Timestamps

`created_at` and `updated_at` are `TIMESTAMPTZ NOT NULL DEFAULT now()` on both tables. The shared
`set_updated_at()` function, attached by a `BEFORE UPDATE` trigger on each table, sets
`updated_at = now()` on every update, even if the statement tries to set another value.
`created_at` is never touched after insertion.

## Dates and timezones

- `reading_date` is a PostgreSQL `DATE`. `node-postgres` would normally convert it to a JavaScript
  `Date` at local midnight, which can move the day in zones such as `Asia/Kolkata`. The
  application registers a parser (`server/src/config/pgTypes.ts`) that returns the plain
  `YYYY-MM-DD` string. Tests confirm this under five session timezones.
- Timestamps are returned as `Date` instants (UTC under the hood) and serialize as ISO strings
  with `Z`.
- `APP_TIMEZONE` defaults to `Asia/Kolkata`. It decides which calendar day "today" is. An invalid
  IANA name makes the server refuse to start. Rejecting future dates is the job of the reading
  API (Part 3).

## Indexes

There are no indexes beyond those created by constraints. Each query shape below is served by
one of them, and tests check the query plans.

| Index                            | Columns                       | Serves                                                                                                                               |
| -------------------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `users_pkey`                     | `id`                          | Lookup by id (for example from a JWT)                                                                                                |
| `users_email_unique`             | `email`                       | Login lookup by normalized email, and email uniqueness                                                                               |
| `readings_pkey`                  | `id`                          | Update or delete one reading                                                                                                         |
| `readings_user_date_slot_unique` | `user_id, reading_date, slot` | One day for one user, history ordered by date (scanned backwards, no sort), monthly range queries, and the one-reading-per-slot rule |

A separate `(user_id, reading_date)` index would duplicate the leading columns of the unique index
and slow writes for no gain, so it was not added.

## Embedded test database

`pnpm test` does not need PostgreSQL installed. `server/tests/helpers/globalSetup.ts` starts a
temporary PostgreSQL server from the `embedded-postgres` dev dependency (temporary data directory,
random port, deleted afterwards). Each test file creates and drops its own database on it. It never
reads `DATABASE_URL` from `server/.env` and cannot touch your development database.

Portability:

- `embedded-postgres` ships one binary package per platform (macOS arm64 and x64, Linux x64, arm64,
  arm, ia32 and ppc64, Windows x64). pnpm installs only the one that matches the machine.
  `pnpm-workspace.yaml` permits the install script of each of those packages by name and nothing
  else. A wildcard is not used.
- The test run has been executed on macOS arm64 only. Linux and Windows have **not** been tested.
- On Linux, PostgreSQL refuses to start as `root`, so run the tests as a normal user (this matters
  in some containers).
- If `embedded-postgres` does not work on a machine, the migrations and schema can still be
  checked by hand against any PostgreSQL 14+ server with `pnpm db:migrate`.
