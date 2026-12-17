# StatusPulse

[![CI](https://github.com/dkadchha2845/statuspulse/actions/workflows/ci.yml/badge.svg)](https://github.com/dkadchha2845/statuspulse/actions/workflows/ci.yml)

**Uptime and API health monitoring for small teams, students and freelancers.** Add the URLs
you care about; StatusPulse checks them on a schedule, tracks uptime and response time,
confirms outages before raising them, and keeps a history of every incident. Built with the
MERN stack (MongoDB, Express, React, Node.js).

![StatusPulse dashboard](docs/screenshots/dashboard.png)

**Contents:**

1. [Project name and description](#statuspulse)
2. [Features](#features)
3. [Technologies used](#technologies-used)
4. [Application architecture](#application-architecture)
5. [Setup and installation](#setup-and-installation)
6. [Running the application](#running-the-application)
7. [Screenshots](#screenshots)
8. [AI development experience: how I used Code0](#ai-development-experience-how-i-used-code0)
9. [Code0 tasks](#code0-tasks)

Also: [Deployment](#deployment-render--mongodb-atlas) ·
[Known limitations](#known-limitations) · [Documentation](#documentation)

## Why

People who deploy a portfolio, a side project or a small API on free hosting rarely know
**when** it goes down or gets slow. Usually they find out when a user (or an interviewer)
complains. Commercial monitoring tools are more than they need. StatusPulse answers three
questions at a glance: _Is it up? How fast is it? When did it last break, and for how long?_

## Features

- **Accounts.** Register and log in. Sessions use an httpOnly cookie, and each user only
  ever sees their own data.
- **Monitors.** Watch any public `http(s)` URL. Each monitor has:
  - a name, and `GET` or `HEAD` method,
  - a check interval (1–60 min) and a timeout (1–30 s),
  - optionally, the exact status code to expect.
- **Scheduled checks.** A background scheduler checks every active monitor on time. It
  records the status code, response time and a readable error ("Timeout after 10000 ms",
  "DNS lookup failed", …).
- **No false alarms.** A monitor is marked **down** only after **2 failed checks in a
  row**. Going down opens an **incident**. The first successful check closes it and
  records how long the outage lasted.
- **Dashboard.** Live summary cards (up / down / paused, 24h uptime, average response,
  open incidents) and a table of all monitors. It refreshes every 30 s.
- **Monitor details:**
  - uptime %, average response time and a response-time chart for 24 h / 7 d / 30 d;
  - an uptime bar where gaps (paused, no data) are shown honestly;
  - recent incidents and paginated check history.
- **Controls.** Check now, pause / resume, edit, and delete (with a confirmation dialog).
- **Incidents page.** Every outage across all monitors. The All / Ongoing / Resolved filter
  is kept in the URL.
- **Safe by default:**
  - input validation on both sides (zod on the API, matching rules in the form);
  - rate limiting and security headers;
  - an SSRF guard, so private and internal network addresses cannot be monitored;
  - consistent JSON errors, and no leaked internals in production.
- **Demo data.** `npm run seed` creates a demo account with a month of history.

## Screenshots

| Monitor details (7 days)                                        | Incidents                                       |
| --------------------------------------------------------------- | ----------------------------------------------- |
| ![Monitor details](docs/screenshots/monitor-detail.png)         | ![Incidents](docs/screenshots/incidents.png)    |
| **Validation on the add-monitor form**                          | **Phone layout**                                |
| ![Form validation](docs/screenshots/add-monitor-validation.png) | ![Phone](docs/screenshots/mobile-dashboard.png) |

More: [30-day view](docs/screenshots/monitor-30-days.png) ·
[login page](docs/screenshots/login.png). The screenshots show the seeded demo account
running as a production build.

## Technologies used

| Layer    | Technology                                                                          |
| -------- | ----------------------------------------------------------------------------------- |
| Frontend | React 19, React Router 8, Vite, Tailwind CSS 4, Recharts, axios, react-hot-toast    |
| Backend  | Node.js 24, Express 5, Mongoose 9, zod 4, JSON Web Tokens (httpOnly cookie), bcrypt |
| Security | helmet, express-rate-limit, SSRF guard (DNS resolution + private-range block list)  |
| Database | MongoDB Atlas (TTL index expires check history after 30 days)                       |
| Testing  | Vitest, Supertest, mongodb-memory-server, Testing Library — **177 tests**           |
| Tooling  | ESLint, Prettier, GitHub Actions CI, Render Blueprint                               |

## Application architecture

```mermaid
flowchart LR
    UI[React app] -- "/api/* (same origin, httpOnly cookie)" --> API[Express REST API]
    API -- Mongoose --> DB[(MongoDB Atlas)]
    SCH[Scheduler<br/>tick every 15 s] -- "claim due monitors" --> DB
    SCH --> CHK[HTTP checker] -- "GET / HEAD" --> SITES[(Monitored sites)]
    CHK -- "save check, update status,<br/>open / close incident" --> DB
```

One Node process runs the API and the scheduler. In production it also serves the built
React app, so everything is on one origin. Key decisions:

- **Layered backend:** route → auth → zod validation → controller → service → model.
  Business rules live in services, so they are testable without HTTP. Errors from
  anywhere end up in a single error handler that returns
  `{ error: { code, message, details } }`.
- **The schedule lives in MongoDB.**
  - Each monitor stores `nextCheckAt`, and one loop checks whatever is due. A restart
    loses nothing.
  - Before checking a monitor, the scheduler **claims** it with a compare-and-set
    update, so two ticks or two servers never check it twice.
- **Race-safe state machine.**
  - Status changes are conditional updates, so an incident is never opened or closed twice.
  - A check that finishes after its monitor was paused, edited or deleted is discarded.
- **A monitor limit that holds under load.** Each monitor takes a numbered slot below the
  limit, and a unique `(owner, slot)` index makes MongoDB refuse a second monitor in the
  same slot. Even simultaneous requests cannot go over 20 per account.
- **Checks in their own collection.** A 1-minute monitor creates 1,440 checks a day,
  which would quickly outgrow MongoDB's 16 MB document limit if stored inside the monitor.
  A TTL index deletes checks after 30 days.
- **Stats in the database.** A `$facet` + `$dateTrunc` aggregation returns uptime, the
  average and the chart buckets in one query. The client lays the buckets on the full
  time window, so gaps are visible.

Full details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) (data model, indexes, state
diagram, security, deployment, known limitations) and the
[API reference](docs/API.md).

## Setup and installation

### Prerequisites

- **Node.js 22.9+** (24 recommended)
- A **MongoDB** connection string. A free [MongoDB Atlas](https://www.mongodb.com/atlas)
  M0 cluster works:
  1. Create a cluster.
  2. Add a database user.
  3. Under _Network Access_, allow your IP.
  4. Copy the driver connection string. Add a database name before the `?`, for example
     `…mongodb.net/statuspulse?retryWrites=true&w=majority`.

### Setup

```bash
git clone https://github.com/dkadchha2845/statuspulse.git
cd statuspulse
npm run install:all                  # root, server and client dependencies
cp server/.env.example server/.env   # then fill in MONGODB_URI and JWT_SECRET
```

Generate a `JWT_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Every setting is explained in [`server/.env.example`](server/.env.example). Invalid or
missing values stop the server at startup with a clear message.

## Running the application

### Development

```bash
npm run dev
```

- React app: http://localhost:5173. Vite proxies `/api` to the API.
- API: http://localhost:5050. Port 5000 is avoided because macOS uses it for AirPlay.

### Demo data (optional)

```bash
npm run seed
```

This creates or resets the account **`demo@example.com` / `demo-password`**. It has 6
monitors (up, down, paused), about 24,000 generated checks over 30 days, and 5 incidents,
one of them ongoing.

- Only the demo user's data is touched.
- After seeding, the scheduler keeps checking the demo monitors for real.
- The history is generated, but replayed through the same status rules as the real
  checker, so the incidents and statuses agree with the checks.

### Tests and code quality

```bash
npm test              # 103 server tests + 74 client tests
npm run lint          # ESLint (server + client)
npm run format:check  # Prettier
```

Server tests run against an in-memory MongoDB, so they never touch your database. See
[docs/TESTING.md](docs/TESTING.md) for what each suite covers, the manual end-to-end
checklist and the bugs found along the way.

### Run as in production

```bash
npm run build                                # builds client/dist
SERVE_CLIENT=true NODE_ENV=production npm start   # app + API on http://localhost:5050
```

- Production mode requires a `JWT_SECRET` of at least 32 characters.
- The login cookie is marked `Secure`. Chrome and Firefox accept that on
  `http://localhost`; elsewhere, use HTTPS.

## Deployment (Render + MongoDB Atlas)

The repo includes a [Render Blueprint](render.yaml): one free web service that builds the
client, then runs the API, the scheduler and the web app together.

1. In Atlas → _Network Access_, allow `0.0.0.0/0`. Render's free instances have no fixed
   outbound IP.
2. In Render → **New → Blueprint**, pick this repository. When asked, paste your
   `MONGODB_URI`.
   - `JWT_SECRET` is generated by Render.
   - `NODE_ENV=production`, `SERVE_CLIENT=true`, `TRUST_PROXY=1` and
     `ALLOW_PRIVATE_TARGETS=false` are already set in the Blueprint.
3. Wait for the first build (a few minutes), then open the `…onrender.com` URL.
   `/api/health` reports the database status.

On the free plan the service sleeps after about 15 minutes without visitors, and so do
the checks. Overdue checks run as soon as the next request wakes it up.

## Project structure

```
client/   React app: api/, components/, context/, hooks/, pages/, routes/, utils/
server/   Express API: src/{routes,controllers,services,models,validators,middleware,jobs}
          tests/ (Vitest + Supertest), scripts/ (demo seed)
docs/     PLAN · ARCHITECTURE · API · TESTING · CODE0_LOG · screenshots/
```

## AI development experience: how I used Code0

[Code0](https://marketplace.visualstudio.com/items?itemName=frigga.code0) ran inside VS Code,
next to the code. I used it in two ways:

- **Chat with the Code-Zero lead agent, to understand code.** I asked it to explain parts
  of the system (request flow, scheduler, state machine) as interview preparation. Then I
  checked its claims one by one against the code.
- **Plans & Tasks, to build a feature.** My prompt pointed to the spec in
  [docs/API.md](docs/API.md), named the existing patterns to follow, and said what must not
  change. Code0 wrote a plan and I reviewed and approved it. **Run all** then executed the
  tasks on a feature branch, one commit per task, and I verified the result before merging.

**Rules I followed with Code0's output**

- Give it a spec, the files and patterns to follow, and the limits ("don't change other
  files", "no new packages").
- Never take "done" on its word. Run the same checks CI runs (`npm test`, `npm run lint`,
  `npm run format:check`, build), read the diff, and try the feature in the browser.
- Check explanations claim by claim against the code before relying on them.

**Getting Code0 running:** the first attempts only answered "Not logged in · Please run
/login", and `/login` was not available inside the extension. Code0 runs on the Claude
Code CLI, so running `claude auth login` once in a terminal fixed it.

**Other AI tools:** I also used **Claude Code** (Anthropic's AI coding agent, in the
terminal) for most of the planning, implementation, tests and documentation. I chose the
project, the stack and the priorities, answered the design questions it raised, and
directed the work. The same rules applied to its output:

- **Spec first.** [PLAN.md](docs/PLAN.md), [ARCHITECTURE.md](docs/ARCHITECTURE.md) and
  [API.md](docs/API.md) were written before the code, and every result was checked
  against them.
- **Small steps on feature branches**, with lint, tests and build run locally before
  merging.
- **Real usage, not only tests.** Every flow was clicked through in a browser against
  MongoDB Atlas, then again as a production build, at desktop and phone width.

**What verification caught** (real examples from this repo):

- Code0 reported "82 tests pass", but its new test file failed ESLint, which would have
  broken CI ([Code0 log #2](docs/CODE0_LOG.md#2-dashboard-summary-endpoint-built-with-a-code0-plan)).
- Code0 suggested switching a validator to `z.enum`. A quick test showed it would have
  rejected every check interval ([Code0 log #1](docs/CODE0_LOG.md#1-understanding-the-backend-before-the-interview)).
- An AI-written regression test for the login-redirect bug **passed even without the
  fix**, because jsdom batched both navigations. It was replaced by a test that was
  confirmed to fail on the old code and pass on the new.
- All unit tests passed, but the production build returned 500 for every page when the
  project folder path contained a dot-folder. Only running the real build showed it.
- Reviewing the screenshots found a header that overflowed on phones and chart labels that
  looked unevenly spaced.
- A scripted find-and-replace once matched an empty string and corrupted a file. Since
  then, every scripted edit checks that its target appears exactly once.

**Lessons**

- "Tests pass" is not the same as "it works". Run lint and the build, and use the real app.
- A regression test only proves something if you have seen it fail without the fix.
- AI explanations are great for getting oriented quickly, but specific claims (like
  "this query never reads documents") need checking against the code.

## Code0 tasks

The specific tasks where I used Code0 during development. Each one is documented in
[docs/CODE0_LOG.md](docs/CODE0_LOG.md): the exact prompt, what Code0 produced, what I
verified and the outcome.

| #   | Task                                                                                   | Code0 feature                        | Outcome                                                                                              |
| --- | -------------------------------------------------------------------------------------- | ------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| 1   | Explain the backend (request flow, scheduler, state machine, risks) for interview prep | Chat                                 | Accurate walkthrough. 1 wrong claim and 1 harmful suggestion rejected. 2 new limitations documented. |
| 2   | Build `GET /api/dashboard/summary`: service, controller, route                         | Plans & Tasks (plan task 1, Run all) | Merged as specified. Averages successful checks only, consistent with the monitor stats.             |
| 3   | Write the endpoint's tests: empty account, mixed statuses, two-user isolation, 401     | Plans & Tasks (plan task 2, Run all) | 4 tests merged after fixing a lint error Code0 left behind.                                          |

Tasks 2 and 3 were the two tasks of one Code0 plan, committed separately by Code0
([`35d8174`](https://github.com/dkadchha2845/statuspulse/commit/35d8174),
[`6abc99a`](https://github.com/dkadchha2845/statuspulse/commit/6abc99a)). Both are described
in [Code0 log #2](docs/CODE0_LOG.md#2-dashboard-summary-endpoint-built-with-a-code0-plan).

## Known limitations

- On the free hosting plan the server sleeps when idle, and checks pause until the next
  visit.
- Uptime is based on checks, so an outage shorter than the check interval can be missed.
- All checks come from one location.
- No email or Slack alerts yet; the dashboard polls instead of using push updates.
- A few rare crash windows (a server crash between two related writes) are documented
  rather than fixed.

The full list, with causes and possible fixes, is in
[ARCHITECTURE.md § Known limitations](docs/ARCHITECTURE.md#9-known-limitations).

## Documentation

- [Product plan](docs/PLAN.md): problem, users, features, workflows, validation rules
- [Architecture](docs/ARCHITECTURE.md): structure, data model, scheduler, auth, deployment
- [API reference](docs/API.md)
- [Testing](docs/TESTING.md): automated suites, manual checklist, bugs found
- [Code0 usage log](docs/CODE0_LOG.md)
