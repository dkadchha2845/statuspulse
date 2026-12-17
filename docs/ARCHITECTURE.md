# StatusPulse — Architecture

## 1. Overview

```mermaid
flowchart LR
    subgraph Browser
        UI[React app<br/>Vite + Tailwind]
    end
    subgraph Server[Node.js + Express]
        API[REST API<br/>/api/*]
        SCH[Scheduler<br/>runs every 15 s]
        CHK[Checker<br/>HTTP request + timing]
    end
    DB[(MongoDB<br/>Atlas)]
    SITES[(Monitored<br/>websites / APIs)]

    UI -- "JSON over HTTPS<br/>(httpOnly cookie)" --> API
    API -- Mongoose --> DB
    SCH -- "find due monitors" --> DB
    SCH --> CHK
    CHK -- "GET / HEAD" --> SITES
    CHK -- "save check, update status,<br/>open/close incident" --> DB
```

One Node process runs the **API** and the **scheduler**, and in production it also serves
the built **React app**. The browser only talks to the API; the scheduler works in the
background and writes results to MongoDB, which the API then reads.

## 2. Folder structure

```
.
├── client/                 React frontend (Vite + Tailwind)
│   └── src/
│       ├── api/            axios instance (error mapping, 401 handling) + one file per resource
│       ├── components/
│       │   ├── layout/     app shell, auth layout, logo
│       │   ├── ui/         Button, form fields, Card, StatCard, dialogs, loading/error/empty states
│       │   ├── monitors/   monitor table & form, response-time chart, uptime bars, check history
│       │   └── incidents/  incident list
│       ├── context/        AuthContext + AuthProvider (current user, login, register, logout)
│       ├── hooks/          useAuth, useApiQuery (fetch + loading/error + cancel + auto-refresh)
│       ├── pages/          one component per route (details page is lazy-loaded)
│       ├── routes/         ProtectedRoute / GuestRoute + "return to the page you wanted" logic
│       ├── utils/          formatting, monitor form rules, chart timeline helpers
│       └── test/           shared test helpers
├── server/                 Express backend
│   ├── src/
│   │   ├── app.js          builds the Express app (no listen → easy to test)
│   │   ├── server.js       connects DB, starts scheduler, listens, shuts down cleanly
│   │   ├── config/         env (validated with zod), db connection
│   │   ├── routes/         URL → middleware → controller
│   │   ├── controllers/    read request, call service, send response
│   │   ├── services/       business logic (auth, monitors, checker, stats, incidents, dashboard)
│   │   ├── models/         Mongoose schemas + indexes
│   │   ├── validators/     zod schemas for request bodies/queries
│   │   ├── middleware/     auth, validate, error handler, 404, serve the built client
│   │   ├── jobs/           scheduler
│   │   ├── constants/      monitor rules shared by model, validation and checker
│   │   └── utils/          ApiError, auth cookie, concurrency limiter
│   ├── scripts/            demo-data seed (npm run seed)
│   └── tests/              Vitest + Supertest + in-memory MongoDB
├── render.yaml             one-click Render deployment (Blueprint)
└── docs/                   plan, architecture, API, testing, Code0 log, screenshots
```

### Request flow (backend layers)

```
Request → route → [auth] → [validate(zod)] → controller → service → model → MongoDB
                                                   │
   errors thrown anywhere ─────────────────────────┴──► errorHandler → JSON error
```

- **Routes** only wire things together.
- **Controllers** translate HTTP ↔ service calls (no business rules).
- **Services** hold the rules (e.g. "2 failures in a row → down"), so they can be tested
  without HTTP.
- Express 5 forwards errors from `async` handlers to the error handler automatically,
  so there is no `try/catch` or `asyncHandler` wrapper in every controller.

## 3. Data model

```mermaid
erDiagram
    USER ||--o{ MONITOR : owns
    MONITOR ||--o{ CHECK : has
    MONITOR ||--o{ INCIDENT : has
    USER {
        ObjectId _id
        string name
        string email "unique, lowercase"
        string passwordHash "never returned"
    }
    MONITOR {
        ObjectId owner
        string name
        string url
        string method "GET | HEAD"
        number intervalMinutes
        number timeoutMs
        number expectedStatus "nullable"
        boolean isActive "false = paused"
        number slot "place in the owner's limit, never returned"
        string status "pending | up | down"
        number consecutiveFailures
        date nextCheckAt "indexed"
        date lastCheckedAt
        number lastResponseTimeMs
        number lastStatusCode
        string lastError
    }
    CHECK {
        ObjectId monitor
        boolean ok
        number statusCode
        number responseTimeMs
        string error
        date checkedAt "TTL 30 days"
    }
    INCIDENT {
        ObjectId monitor
        ObjectId owner
        date startedAt
        date resolvedAt "null while open"
        string cause
        number durationMs
    }
```

**Indexes**

| Collection | Index                                                          | Why                                    |
| ---------- | -------------------------------------------------------------- | -------------------------------------- |
| users      | `{ email: 1 }` unique                                          | login lookup, no duplicate accounts    |
| monitors   | `{ owner: 1, createdAt: -1 }`                                  | list a user's monitors                 |
| monitors   | `{ isActive: 1, nextCheckAt: 1 }`                              | scheduler finds due monitors fast      |
| monitors   | `{ owner: 1, slot: 1 }` unique, only where `slot` exists       | enforces the per-user monitor limit    |
| checks     | `{ monitor: 1, checkedAt: -1 }`                                | recent checks, stats for a time window |
| checks     | `{ checkedAt: 1 }` TTL                                         | auto-delete history after 30 days      |
| incidents  | `{ owner: 1, startedAt: -1 }`, `{ monitor: 1, startedAt: -1 }` | incident lists                         |

Checks are stored in their own collection (not an array inside the monitor) because a
1-minute monitor creates 1,440 checks a day; an embedded array would grow without limit
and hit MongoDB's 16 MB document cap.

**How the monitor limit is enforced.** "Count the user's monitors, then insert if below
20" is not safe: requests arriving at the same moment all see 19 and all insert (a test
with 25 simultaneous creates ended with 23 monitors). Instead, each monitor takes a
numbered `slot` from 0 to 19, and the unique `(owner, slot)` index makes MongoDB refuse a
second monitor in the same slot. When two requests pick the same free slot, one insert
fails with a duplicate-key error and that request looks for another slot, or gets
`403 MONITOR_LIMIT_REACHED` if none is left. Deleting a monitor frees its slot. Monitors
created before slots existed have none; they still count against the limit, and the
index ignores them.

## 4. Scheduler and checker

Instead of one `setInterval` timer per monitor, each monitor stores **`nextCheckAt`**
in the database. A single loop ("tick") runs every 15 seconds:

1. Find active monitors with `nextCheckAt <= now` (limited batch, oldest first).
2. **Claim** each one with a conditional update: set `nextCheckAt = now + interval`
   only if `nextCheckAt` is still the value we read. If another tick or server instance
   already claimed it, the update matches nothing and we skip it — so a monitor is never
   checked twice for the same slot.
3. Run claimed checks with a **concurrency limit** (5 at a time) so a user with many
   slow URLs cannot overload the server.
4. For each result: update the monitor's status (state machine below), then save a
   `Check`. The update is conditional on the monitor still existing, being active and
   having the same URL, so a check that finishes after the monitor was paused, deleted
   or edited is thrown away.
5. Status changes are **compare-and-set** updates: the expected current status is part
   of the query (e.g. "set status to down where status is not down"). MongoDB updates a
   single document atomically, so if two checks of the same monitor finish together
   (scheduler + "Check now"), only one can win — an incident is never opened twice.

Because the schedule lives in MongoDB, a server restart loses nothing: overdue monitors
are simply picked up on the first tick.

### Status state machine

```mermaid
stateDiagram-v2
    [*] --> pending : created / resumed / URL edited
    pending --> up : check succeeds
    pending --> pending : 1st failure
    pending --> down : 2nd failure in a row → open incident
    up --> up : success
    up --> up : 1st failure (counter = 1)
    up --> down : 2nd failure in a row → open incident
    down --> down : failure
    down --> up : success → close incident (duration)
```

Pausing a monitor stops checks and closes any open incident. Resuming sets it back to
`pending` and schedules a check on the next tick. An incident's `startedAt` is the time
the outage was **confirmed** (the 2nd failed check), the same convention most uptime
tools use.

### The HTTP check

- Node's built-in `fetch` with `AbortSignal.timeout(timeoutMs)`.
- Time measured with `performance.now()` until the response headers arrive.
- For `GET`, the response body is cancelled after the headers arrive — we only need the
  status code, not a possibly large page.
- **Redirects are not followed**: a `3xx` counts as up. This also means a redirect cannot
  send the checker to a private address.
- The SSRF guard runs again before every check (a domain's DNS can change after the
  monitor was created).
- Errors are turned into short readable messages
  (`Timeout after 10000 ms`, `DNS lookup failed`, `Connection refused`, …).

## 5. Authentication

- Passwords hashed with **bcrypt** (cost 12; lower in tests for speed).
- On register/login the server signs a **JWT** (`{ sub: userId }`, 7-day expiry) and
  sets it as an **httpOnly, SameSite=Lax cookie** — JavaScript in the page cannot read
  it, which protects it from XSS theft.
- `auth` middleware verifies the cookie on protected routes and sets `req.user`.
- The browser always calls the API on the **same origin** (`/api/...`):
  Vite's dev proxy forwards to `localhost:5050` locally, and in production Express serves
  the built React app itself. That keeps the cookie first-party (browsers like Safari
  block third-party cookies) and means CORS is not needed at all.

## 6. Error handling

Every error response has the same shape:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request",
    "details": [{ "field": "url", "message": "Must be a valid http(s) URL" }]
  }
}
```

| Source                        | Status | Code                                            |
| ----------------------------- | ------ | ----------------------------------------------- |
| zod validation fails          | 400    | `VALIDATION_ERROR`                              |
| bad MongoDB id in URL         | 400    | `INVALID_ID`                                    |
| missing/invalid/expired token | 401    | `UNAUTHORIZED`                                  |
| wrong email or password       | 401    | `INVALID_CREDENTIALS`                           |
| monitor limit reached         | 403    | `MONITOR_LIMIT_REACHED`                         |
| creates kept colliding (rare) | 409    | `CONFLICT`                                      |
| resource missing or not yours | 404    | `NOT_FOUND`                                     |
| duplicate email               | 409    | `EMAIL_TAKEN`                                   |
| "Check now" on paused monitor | 409    | `MONITOR_PAUSED`                                |
| too many requests             | 429    | `RATE_LIMITED`                                  |
| anything unexpected           | 500    | `INTERNAL_ERROR` (details hidden in production) |

Successful responses are wrapped as `{ "data": ... }` (plus `meta` when useful).

## 7. Security measures

- `helmet` security headers, JSON body limit 10 kb.
- Rate limits: login/register 20 requests / 15 min per IP; whole API 300 / 15 min.
- Request bodies are validated with zod and unknown fields are stripped, so a client
  cannot set server-owned fields such as `owner` or `status` (mass assignment).
- Only `http`/`https` URLs accepted. In production, URLs that resolve to private,
  loopback or link-local addresses are rejected (prevents using the checker to probe
  the server's internal network — SSRF).
- Passwords never returned (`select: false`); login errors do not reveal whether the
  email exists.

## 8. Deployment

```
Browser ──► Render web service (one Node process)
              ├── /api/*   REST API
              ├── /*       built React app (index.html for every page URL)
              └── scheduler (background checks)
              │
              ▼
           MongoDB Atlas (M0 free cluster)
```

`render.yaml` describes the service, so Render can create it as a **Blueprint**. The build
runs `npm run build` for the client. With `SERVE_CLIENT=true`, Express serves
`client/dist`:

- Hashed files in `/assets` are cached for a year.
- `index.html` is never cached, so a new deploy shows up immediately.
- Any other page URL (e.g. `/monitors/123`) gets `index.html`, so React Router can handle
  deep links and page refreshes.

Unknown `/api` routes still get the JSON 404.

One service instead of a separate static host keeps the login cookie first-party and
leaves only one thing to deploy. The cost: the free instance sleeps, and while it sleeps
the site does too.

## 9. Known limitations

- **Free hosting sleeps.** Render's free tier stops the server after ~15 minutes without
  requests, which also pauses the scheduler. Checks resume (overdue ones first) when the
  next request wakes it up. A paid instance or an external keep-alive ping avoids this.
- **Uptime is check-based**: uptime % = successful checks ÷ all checks, not exact
  seconds of downtime. Short outages between two checks can be missed.
- **Single location**: all checks come from one server, so a network problem on our
  side looks like an outage of the monitored site.
- **DNS rebinding**: the SSRF guard resolves the host just before `fetch` does; a
  malicious DNS server could answer differently the second time. Fully closing this
  needs a custom HTTP agent that connects to the already-checked IP.
- **Blocked ports**: `fetch` refuses ports on the WHATWG "bad ports" list (e.g. 25,
  6000); such monitors fail with "This port is blocked for HTTP checks".
- **No transactions on delete**: deleting a monitor removes its checks and incidents in
  separate queries. If the server crashed in between, orphaned history would remain
  (hidden from users, and checks still expire through the TTL index).
- **Incidents are not cleaned up by TTL**: checks expire after 30 days, incidents do not.
  Orphaned incidents from an interrupted delete (see above) therefore stay in the
  database, hidden from users. A periodic cleanup job, or a transaction, would fix it.
- **Monitor update and check insert are two writes**: `recordCheckResult` updates the
  monitor, then inserts the `Check`. If the server crashed in between, the status change
  would have no matching row in the check history.
- **One scheduler per process**: the `running` flag only prevents overlapping ticks within
  one Node process. With several instances the `nextCheckAt` claim still prevents
  duplicate checks, but each instance queries for due monitors.
- **Polling, not push**: the dashboard refreshes on a timer instead of WebSockets.
- **No alert notifications** (email/Slack) yet — planned stretch goal.
- **Small screens**: the app works on phones, but wide tables (monitors, check history)
  scroll sideways instead of turning into cards.
