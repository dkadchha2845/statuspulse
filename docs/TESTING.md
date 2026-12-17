# StatusPulse — Testing

```bash
npm test              # server + client test suites
npm run lint          # ESLint for both
npm run format:check  # Prettier
```

GitHub Actions ([`ci.yml`](../.github/workflows/ci.yml)) runs lint + tests for the server
and lint + tests + production build for the client on every push to `main` and every
pull request.

## 1. Automated tests — 177 in total

### Server: 103 tests (Vitest + Supertest + in-memory MongoDB)

Each test file gets its own throwaway MongoDB (`mongodb-memory-server`), so tests never touch
a real database. HTTP tests call the Express app directly (no port needed), and the
checker is tested against a small local HTTP server instead of the internet.

| File                        | Tests | What it covers                                                                                                                                                                                                                      |
| --------------------------- | ----: | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `auth.test.js`              |    12 | register/login/logout/me, httpOnly cookie, duplicate email (any case), same 401 for wrong password and unknown email, tampered token, deleted user, 72-char limit                                                                   |
| `monitors.test.js`          |    15 | CRUD, validation, unknown fields stripped, another user's monitor → 404, monitor limit (also with 25 simultaneous creates, with older monitors, and after a delete), URL change resets status, pause/resume, delete removes history |
| `checkState.test.js`        |     9 | up/down state machine: 2 failures → down + incident, recovery closes it, results for paused/edited/deleted monitors are discarded                                                                                                   |
| `httpCheck.test.js`         |    10 | status rules, expected status, timeout, connection refused, redirects not followed, configured method, blocked ports explained                                                                                                      |
| `scheduler.test.js`         |     7 | only due + active monitors, two parallel ticks never double-check, next check time, one failure doesn't stop others, concurrency limit, Check now                                                                                   |
| `statsAndIncidents.test.js` |     8 | uptime %, average response and buckets per range, check-history paging, incident filters and query validation                                                                                                                       |
| `urlGuard.test.js`          |    16 | SSRF guard: private, loopback, link-local and IPv6 ranges blocked (incl. the cloud metadata address), public addresses allowed                                                                                                      |
| `dashboard.test.js`         |     4 | summary counts (paused counted only as paused), 24h uptime/average, two-user isolation, 401 (written by Code0, see the Code0 log)                                                                                                   |
| `serveClient.test.js`       |    12 | production client serving: deep links get `index.html`, asset caching, API and JSON 404s still work, build missing → clear error                                                                                                    |
| `demoData.test.js`          |     6 | demo seed history is consistent with the real status rules (incidents start on the 2nd failure, ongoing outage stays open)                                                                                                          |
| `health.test.js`            |     4 | health check, JSON 404, malformed JSON → 400, security headers                                                                                                                                                                      |

### Client: 74 tests (Vitest + Testing Library + jsdom)

| File                                                       | Tests | What it covers                                                                          |
| ---------------------------------------------------------- | ----: | --------------------------------------------------------------------------------------- |
| `utils/monitor.test.js`                                    |    20 | form validation, form ↔ API conversion (seconds ↔ ms), server field-error mapping       |
| `utils/format.test.js`                                     |    10 | response time, percent, duration and relative-time formatting                           |
| `utils/stats.test.js`                                      |     7 | timeline slots aligned with MongoDB's `$dateTrunc` buckets, chart axis ticks            |
| `routes/RouteGuards.test.jsx`, `routes/redirect.test.js`   |     9 | protected/guest routes, returning to the page the user asked for after login            |
| `hooks/useApiQuery.test.jsx`                               |     5 | loading/error/data states, refetch, no stale data from a previous filter after an error |
| `pages/LoginPage.test.jsx`, `pages/DashboardPage.test.jsx` |     9 | login errors and redirect (full flow), dashboard data/summary/empty/error states        |
| `components/…` (MonitorForm, ConfirmDialog, StatusBadge)   |    14 | field errors, server errors, dialog focus/Escape/loading, status labels                 |

## 2. Manual end-to-end checklist

Run in a real browser against MongoDB Atlas (development) and against the production build
(`npm run build` + `SERVE_CLIENT=true`, see the README). All items passed on 17 Dec 2026.

| #   | Scenario                                                     | Expected                                                                |
| --- | ------------------------------------------------------------ | ----------------------------------------------------------------------- |
| 1   | Register with an invalid email / short password              | inline field errors; errors clear while typing                          |
| 2   | Register, then land on the dashboard                         | empty state with an "Add monitor" action                                |
| 3   | Add a monitor for `https://example.com`, press **Check now** | status Pending → Up, chart and check history fill in                    |
| 4   | Edit it to expect HTTP 404, check twice                      | Pending after edit → Down after 2 failures, ongoing incident appears    |
| 5   | Incidents page, switch All / Ongoing / Resolved              | list filters, URL keeps `?status=` (refresh keeps the filter)           |
| 6   | Pause the down monitor                                       | incident resolved, **Check now** disabled, dashboard shows Paused       |
| 7   | Delete with the confirmation dialog                          | monitor and history gone; opening its old URL shows "Monitor not found" |
| 8   | Unknown URL, e.g. `/nope`                                    | 404 page                                                                |
| 9   | Log out, open `/incidents?status=open`, log in               | sent to login, then back to `/incidents?status=open`                    |
| 10  | Wrong password                                               | "Invalid email or password", no false "session expired" message         |
| 11  | Production build: refresh on `/monitors/<id>`                | page loads (served `index.html`), session kept                          |
| 12  | Phone width (390 px)                                         | header fits, cards stack, tables scroll sideways                        |

## 3. Bugs found during testing (all fixed, each with a regression test where possible)

| Bug                                                                                           | Found by                               | Fix                                                                                   |
| --------------------------------------------------------------------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------- |
| After being sent to `/login`, logging in went to `/` instead of the page the user wanted      | manual test                            | shared `getPostLoginPath`; RouteGuards test fails on the old code                     |
| An error after changing the incidents filter kept showing the **previous** filter's results   | manual test                            | `useApiQuery` keeps old data only for the same query key                              |
| Uptime bar showed one bucket as a full-width bar for a new monitor                            | manual test                            | `buildTimeline` lays buckets out on the full window, empty slots grey                 |
| Register form kept stale errors while typing                                                  | manual test                            | errors clear on edit                                                                  |
| `index.html` returned 500 when the project path contained a dot-folder (e.g. `~/.projects/…`) | production smoke test                  | `sendFile` with `root`; the test now builds its fake app inside a dot-folder          |
| "Log out" was cut off on phone-width screens                                                  | screenshot review                      | tighter header spacing, logo shows only the icon below 420 px                         |
| 7-day chart labels looked unevenly spaced (ticks every 1.75 days, labelled with dates)        | screenshot review                      | ticks on round local times: every 4 h / midnight / 5th midnight (`buildTimeTicks`)    |
| Code0's dashboard test failed ESLint (unused variable), which would have broken CI            | running `npm run lint`                 | see [Code0 log #2](CODE0_LOG.md#2-dashboard-summary-endpoint-built-with-a-code0-plan) |
| 25 simultaneous "add monitor" calls created 23 monitors, over the limit of 20                 | code review, then a service-level test | numbered slots with a unique `(owner, slot)` index; the test fails on the old code    |
| First client bundle was 782 kB                                                                | build output                           | the details page (with the chart library) is lazy-loaded; main bundle 360 kB          |

Known issues that are documented rather than fixed are listed in
[ARCHITECTURE.md § Known limitations](ARCHITECTURE.md#9-known-limitations).
