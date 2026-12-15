# StatusPulse — Product Plan

## 1. Problem

Students, freelancers and small teams deploy websites and APIs on free or cheap hosting,
but they rarely know **when** those services go down or get slow. They usually find out
when a user (or an interviewer) complains. Paid monitoring tools are overkill for them.

**StatusPulse** watches a list of URLs on a schedule, records whether each one answered
correctly and how fast, and shows uptime, response-time trends and an outage history on
one dashboard.

## 2. Target users

| User                                        | Need                                                 |
| ------------------------------------------- | ---------------------------------------------------- |
| Student with a deployed portfolio / project | Know if the demo link is alive before sharing it     |
| Small team running an API                   | See outages and slowdowns, with how long each lasted |
| Developer testing a deploy                  | "Check now" button to confirm a fix worked           |

## 3. Core features (MVP)

1. **Accounts** — register, log in, log out. Each user sees only their own monitors.
2. **Monitors (CRUD)** — add a URL to watch with a name, HTTP method (GET/HEAD),
   check interval, timeout and (optionally) the exact status code expected.
3. **Scheduled checks** — the server checks every active monitor at its interval and
   stores the result (up/down, status code, response time, error).
4. **Status & incidents** — a monitor is marked **down** only after
   **2 failed checks in a row** (avoids false alarms from one network blip). Going down
   opens an **incident**; the first successful check after that closes it and records
   how long the outage lasted.
5. **Dashboard** — summary cards (total / up / down / paused, open incidents) and a table
   of monitors with current status, 24h uptime %, average response time, last check.
6. **Monitor details** — uptime % and response-time chart for 24h / 7d / 30d,
   incident history, recent checks.
7. **Controls** — pause / resume a monitor, run a check now, edit, delete.
8. **Incidents page** — every incident across all monitors, filter open / resolved.

### Stretch goals (only if time allows)

- Webhook alerts (POST to a Discord/Slack webhook when an incident opens/closes).
- Public status page per user.

### Out of scope

- Multi-region checks, SMS/email alerts, team accounts/roles, keyword/body assertions.

## 4. User workflows

```
Register / Login
      │
      ▼
Dashboard ──► Add monitor (form, validated) ──► monitor appears as "Pending"
      │                                             │
      │                         scheduler checks it within its interval
      │                                             ▼
      │                                    status Up / Down, stats fill in
      ▼
Monitor details ──► Check now · Pause/Resume · Edit · Delete (with confirmation)
      │
      ▼
Incidents page ──► see open / resolved outages and how long they lasted
```

1. **First-time user**: Register → lands on an empty dashboard with an
   "Add your first monitor" prompt → adds `https://example.com`, interval 1 min →
   sees it go from _Pending_ to _Up_ → opens details to see the chart.
2. **Outage**: a monitored site starts failing → after 2 failed checks the monitor
   turns _Down_ and an incident opens → when the site recovers the incident closes
   with its duration.
3. **Maintenance**: user pauses a monitor → no checks run, any open incident is closed →
   user resumes → monitor goes back to _Pending_ and is checked on the next tick.

## 5. Business rules & validation

| Field             | Rule                                                           |
| ----------------- | -------------------------------------------------------------- |
| Name              | required, 1–60 characters                                      |
| URL               | required, valid `http://` or `https://` URL, max 2048 chars    |
| Method            | `GET` or `HEAD` (default `GET`)                                |
| Interval          | one of 1, 5, 10, 15, 30, 60 minutes (default 5)                |
| Timeout           | 1,000–30,000 ms (default 10,000)                               |
| Expected status   | optional, 100–599. If empty, any 200–399 response counts as up |
| Monitors per user | max 20 (configurable)                                          |
| Email             | valid, unique (case-insensitive)                               |
| Password          | 8–72 characters (72 is bcrypt's limit)                         |

- A check is **successful** when a response arrives within the timeout and its status
  matches the rule above. Timeouts, DNS errors and refused connections are failures.
- **Uptime %** = successful checks ÷ total checks in the time window × 100.
- **Average response time** uses successful checks only.
- Check history older than **30 days** is deleted automatically (MongoDB TTL index).
- Accessing another user's monitor returns **404** (we do not reveal that it exists).

## 6. Development phases

| #   | Phase         | Output                                                          |
| --- | ------------- | --------------------------------------------------------------- |
| 1   | Plan          | This document, `ARCHITECTURE.md`, `API.md`                      |
| 2   | Setup         | Repo, server + client skeleton, lint, health endpoint, CI       |
| 3   | Backend       | Auth, monitors, checker, scheduler, incidents, stats, API tests |
| 4   | Frontend      | Auth pages, dashboard, monitor form & details, incidents page   |
| 5   | Test & debug  | Full test run, manual checklist (`TESTING.md`), bug fixes       |
| 6   | Docs & deploy | README, screenshots, demo video, Vercel + Render + Atlas        |
