# Code0 Usage Log

How [Code0](https://marketplace.visualstudio.com/items?itemName=frigga.code0) (Frigga Labs'
VS Code extension) was used on StatusPulse. Each entry records the exact prompt, what Code0
produced, how its output was checked, and what was changed or rejected. The prompts and
answers are taken from Code0's own saved session history in VS Code.

| #   | Activity                                   | Code0 feature                         | Result                                                            |
| --- | ------------------------------------------ | ------------------------------------- | ----------------------------------------------------------------- |
| 1   | Understand the backend for the interview   | Chat (Code-Zero lead agent)           | Accurate walkthrough; 1 wrong claim and 1 bad suggestion rejected |
| 2   | Build `GET /api/dashboard/summary` + tests | Plans & Tasks (planned mode, Run all) | Endpoint merged; a lint error Code0 left behind was fixed         |

---

### 1. Understanding the backend before the interview

- **Phase / category:** application understanding
- **Code0 feature used:** Chat with the Code-Zero lead agent (read-only question, no
  files changed)
- **Prompt I gave:**
  > I'm building StatusPulse, a MERN uptime monitor (see docs/ARCHITECTURE.md). Explain the
  > backend as if preparing me for a technical interview: (1) trace POST /api/monitors from
  > the route to MongoDB, naming each file and function; (2) how server/src/jobs/scheduler.js
  > picks which monitors to check, and why it can't check the same monitor twice; (3) the
  > up/down state machine in server/src/services/check.service.js and why its database
  > updates are conditional; (4) anything risky, unclear or missing.
- **What Code0 produced:** Code0 read about ten files and answered in four parts:
  - A layer-by-layer trace of `POST /api/monitors`: `helmet` → `express.json` (10 kb
    limit) → `cookieParser` → rate limit → `requireAuth` → `validate(createMonitorSchema)`
    → `monitor.controller.create` → `monitor.service.createMonitor` (monitor limit, SSRF
    guard, `Monitor.create` with `nextCheckAt = now`).
  - The scheduler: a `running` flag stops overlapping ticks, and the first tick runs at
    startup. The due query is sorted by `nextCheckAt` and capped at 100. Each monitor is
    then claimed with a compare-and-set `updateOne` on `nextCheckAt`, and claimed
    monitors are checked 5 at a time.
  - The state machine: the `stillValid` filter on every update, and why a success uses
    two queries (so a down → up recovery is detected atomically). It also covered the
    atomic `$inc`, and the separate compare-and-set that opens an incident exactly once.
  - A list of risks:
    - DNS rebinding.
    - The non-transactional monitor delete.
    - The per-process `running` flag.
    - Check-based uptime.
    - No push updates and no alerts.
    - Monitor update and `Check` insert are not in one transaction.
- **How it helped:**
  - A clear script for explaining the backend in the interview.
  - It found two limitations that were not documented yet:
    - Incidents left behind by an interrupted delete never expire (only checks have a TTL).
    - A crash between the monitor update and `Check.create` changes the monitor's status
      with no matching check in its history.
- **What I verified myself (and how):** I checked every file, function and number it named
  against the code:
  - `BATCH_SIZE = 100`, `.sort({ nextCheckAt: 1 })`, the `running` flag and the immediate
    `tick()` in `scheduler.js`.
  - `User.findById` in `middleware/auth.js`.
  - The three queries in `deleteMonitor`.
  - The `.populate()` + `.filter()` that hides orphaned incidents in `incident.service.js`.
  - The 400 error from `assertUrlAllowed`.
- **What I changed or rejected:**
  - **Wrong claim, rejected:** "MongoDB can satisfy the whole query from the index without
    touching any document." The scheduler's `Monitor.find()` returns whole monitor
    documents, so this is not a covered query. The `{ isActive: 1, nextCheckAt: 1 }` index
    avoids a collection scan, but the documents are still read.
  - **Bad suggestion, rejected:** replace `z.literal(INTERVAL_OPTIONS)` with `z.enum`. I
    tested it in Node: in Zod 4 `z.enum` is for strings, and `z.enum([1, 5, 10]).safeParse(5)`
    fails. The change would have rejected every check interval. `z.literal([...])` is the
    correct Zod 4 way to accept a fixed set of numbers.
  - One sentence about the compare-and-set claim was muddled. The conclusion was right
    (only the first update wins), so no action was needed.
- **Outcome:** no code changes. The two new limitations were added to
  [ARCHITECTURE.md § Known limitations](ARCHITECTURE.md#9-known-limitations).

---

### 2. Dashboard summary endpoint, built with a Code0 plan

- **Phase / category:** API creation + testing
- **Code0 feature used:** Plans & Tasks (planned mode). Code0 wrote a plan, I approved
  it, then **Run all** executed the tasks on branch `feat/dashboard-summary`, with one
  commit per task.
- **Prompt I gave:**
  > Implement GET /api/dashboard/summary exactly as specified in docs/API.md (Dashboard
  > section). Follow the existing pattern in server/src: a route file using requireAuth, a
  > controller, and a service; reuse DAY_MS and toPercent from services/stats.service.js.
  > Rules: a paused monitor (isActive=false) counts only as "paused", not under its status;
  > uptime24h and avgResponseMs24h cover all of the user's checks in the last 24 hours
  > (null if none); openIncidents counts incidents with resolvedAt null. Mount it in
  > routes/index.js and don't change other existing files. Add server/tests/dashboard.test.js
  > using loginAsNewUser from tests/helpers.js, covering an empty account, mixed statuses
  > including paused, data isolation between two users, and 401 without login. Run npm test
  > in server/ at the end.
- **Getting it to run:**
  - The first three attempts only answered "Not logged in · Please run /login", and
    `/login` "isn't available in this environment". Code0 runs on the Claude Code CLI, so
    the fix was to run `claude auth login` once in a terminal.
  - "Coffee mode" refused to start without an approved plan, which is how it is designed
    to work.
- **What Code0 produced:**
  - A two-task plan: (1) service + controller + route + mount; (2) tests.
  - After approval: `dashboard.service.js`, `dashboard.controller.js`,
    `dashboard.routes.js`, a 2-line change to `routes/index.js`, and
    `tests/dashboard.test.js` with 4 tests.
  - It ran `npm test` (82/82 passed) and committed each task as
    [`35d8174`](https://github.com/dkadchha2845/statuspulse/commit/35d8174) and
    [`6abc99a`](https://github.com/dkadchha2845/statuspulse/commit/6abc99a).
- **How it helped:**
  - The code follows the project's own patterns: a thin controller, logic in the service,
    and a router that applies `requireAuth`.
  - It reuses `DAY_MS` and `toPercent` instead of copying them.
  - On its own it averaged response time over **successful checks only**, which matches
    the monitor stats endpoint.
  - The tests include a two-user isolation case.
- **What I verified myself (and how):**
  - Re-ran `npm test`: 82/82 passed.
  - **Ran `npm run lint`, which failed.** Code0 had only run the tests. `dashboard.test.js`
    destructured an unused `r3`, so ESLint's `no-unused-vars` failed and CI would have
    gone red. `npm run format:check` also flagged the file.
  - Read the service: a paused monitor is counted only as paused; `$avg` over
    `$cond: ['$ok', '$responseTimeMs', null]` ignores failed checks; an account with no
    checks gives `null`.
  - Called the endpoint on the real Atlas database after merging. The response matched
    the dashboard cards: `{ total: 1, up: 1, … }`, `uptime24h: 100`,
    `avgResponseMs24h: 427`.
- **What I changed or rejected:**
  [`41ea26c`](https://github.com/dkadchha2845/statuspulse/commit/41ea26c) replaced the
  unused variable with an array hole (`const [r1, r2, , r4]`) and applied Prettier.
  Nothing in the endpoint logic needed changing.
- **Outcome:** merged into `main` in
  [`2366004`](https://github.com/dkadchha2845/statuspulse/commit/2366004). The dashboard's
  summary cards use this endpoint. Lesson: an AI agent saying "tests pass" is not the same
  as "CI passes". Run the same checks CI runs.

---

## Entry template

### <n>. <short title>

- **Phase / category:**
- **Code0 feature used:**
- **Prompt I gave:**
- **What Code0 produced / suggested:**
- **How it helped:**
- **What I verified myself (and how):**
- **What I changed or rejected:**
- **Outcome:** (commit hash / PR link)
