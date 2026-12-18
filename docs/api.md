# API reference

The Express API is served under `/api`. Locally it runs on `http://localhost:5001`.

Responses use `{ "success": true, "data": { ... } }`. Errors use
`{ "success": false, "error": { "code", "message", "details"? } }`. The server refuses to start when
required environment variables are missing or invalid.

## Health

| Method | Path                | Description                                                               |
| ------ | ------------------- | ------------------------------------------------------------------------- |
| GET    | `/api/health`       | Liveness. Always 200 while Express runs, independent of the database      |
| GET    | `/api/health/ready` | Readiness. Runs `SELECT 1`: 200 if PostgreSQL answers, 503 if it does not |

Health responses never include connection details.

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

## Readings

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

**Errors:**

| Status | `code`                | Message                                                                                                                                                            |
| ------ | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 400    | `VALIDATION_ERROR`    | `details.issues` lists each field, e.g. `Date cannot be in the future.`, `Please enter a glucose value.`, `Value must be a whole number between 40 and 600 mg/dl.` |
| 401    | `UNAUTHORIZED`        | `Authentication required`                                                                                                                                          |
| 404    | `READING_NOT_FOUND`   | `Reading not found.`                                                                                                                                               |
| 409    | `READING_SLOT_EXISTS` | `You already have an After lunch reading for this date.`                                                                                                           |
| 409    | `DAILY_LIMIT_REACHED` | `You can add only 4 readings per day.`                                                                                                                             |

## Reports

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
