# StatusPulse — API Reference

Base URL: `/api` · JSON only · Auth via the `sp_token` httpOnly cookie set at login.

- Success: `{ "data": ..., "meta"?: ... }`
- Error: `{ "error": { "code", "message", "details"? } }` (see `ARCHITECTURE.md` §6)
- 🔒 = requires login

## Health

### `GET /api/health`

`200` → `{ "data": { "status": "ok", "db": "connected", "uptimeSeconds": 42 } }`
Returns `503` with `db: "disconnected"` if MongoDB is not reachable.

## Auth

### `POST /api/auth/register`

Body: `{ "name": "Asha", "email": "asha@example.com", "password": "secret123" }`
`201` → `{ "data": { "user": { "id", "name", "email", "createdAt" } } }` + sets cookie
Errors: `400 VALIDATION_ERROR`, `409 EMAIL_TAKEN`, `429 RATE_LIMITED`

### `POST /api/auth/login`

Body: `{ "email", "password" }`
`200` → `{ "data": { "user" } }` + sets cookie
Errors: `400`, `401 INVALID_CREDENTIALS`, `429`

### `POST /api/auth/logout`

`204` — clears the cookie.

### `GET /api/auth/me` 🔒

`200` → `{ "data": { "user" } }` · `401 UNAUTHORIZED` if not logged in.

## Monitors 🔒

Monitor object:

```json
{
  "id": "665f…",
  "name": "Portfolio",
  "url": "https://example.com",
  "method": "GET",
  "intervalMinutes": 5,
  "timeoutMs": 10000,
  "expectedStatus": null,
  "isActive": true,
  "status": "up",
  "consecutiveFailures": 0,
  "lastCheckedAt": "2026-12-15T10:00:00.000Z",
  "lastResponseTimeMs": 182,
  "lastStatusCode": 200,
  "lastError": null,
  "nextCheckAt": "…",
  "createdAt": "…",
  "updatedAt": "…"
}
```

### `GET /api/monitors`

List the user's monitors, newest first, each with 24h stats.
`200` → `{ "data": [ { ...monitor, "uptime24h": 99.31, "avgResponseMs24h": 190 } ] }`

### `POST /api/monitors`

Body: `{ "name", "url", "method"?, "intervalMinutes"?, "timeoutMs"?, "expectedStatus"? }`
`201` → `{ "data": monitor }` (status `pending`, checked on the next scheduler tick)
Errors: `400`, `403 MONITOR_LIMIT_REACHED`, `409 CONFLICT` (only if many simultaneous
creates and deletes keep colliding; try again)

### `GET /api/monitors/:id`

`200` → `{ "data": monitor }` · `400 INVALID_ID` · `404 NOT_FOUND`

### `PATCH /api/monitors/:id`

Body: any subset of the create fields.
Changing `url`, `method`, `timeoutMs` or `expectedStatus` resets the monitor to
`pending` and closes any open incident (old results no longer apply).
`200` → `{ "data": monitor }`

### `DELETE /api/monitors/:id`

Deletes the monitor and all its checks and incidents. `204`

### `POST /api/monitors/:id/pause` · `POST /api/monitors/:id/resume`

`200` → `{ "data": monitor }`

### `POST /api/monitors/:id/check`

Runs a check immediately (same logic as the scheduler).
`200` → `{ "data": { "check": { "ok", "statusCode", "responseTimeMs", "error", "checkedAt" }, "monitor" } }`
Errors: `409 MONITOR_PAUSED` (resume it first)

### `GET /api/monitors/:id/checks?limit=20&before=<ISO date>`

Newest first, cursor pagination (`limit` 1–100, default 20).
`200` → `{ "data": [check, …], "meta": { "nextCursor": "2026-12-15T09:40:00.000Z" | null } }`

### `GET /api/monitors/:id/stats?range=24h|7d|30d`

`200` →

```json
{
  "data": {
    "range": "24h",
    "bucketMinutes": 15,
    "uptime": 99.31,
    "avgResponseMs": 190,
    "totalChecks": 288,
    "failedChecks": 2,
    "series": [
      { "time": "2026-12-14T10:00:00.000Z", "avgResponseMs": 175, "uptime": 100, "checks": 3 }
    ]
  }
}
```

Bucket size: 24h → 15 min, 7d → 2 h, 30d → 6 h. `uptime`/`avgResponseMs` are `null`
when there are no checks yet.

## Incidents 🔒

Incident object:

```json
{
  "id": "…",
  "monitor": { "id": "…", "name": "Portfolio", "url": "…" },
  "startedAt": "…",
  "resolvedAt": null,
  "cause": "HTTP 503",
  "durationMs": null
}
```

### `GET /api/incidents?status=open|resolved|all&monitorId=&limit=20&before=`

Newest first, cursor pagination like checks.
`200` → `{ "data": [incident, …], "meta": { "nextCursor": … } }`

## Dashboard 🔒

### `GET /api/dashboard/summary`

`200` →

```json
{
  "data": {
    "monitors": { "total": 4, "up": 2, "down": 1, "pending": 0, "paused": 1 },
    "openIncidents": 1,
    "uptime24h": 97.5,
    "avgResponseMs24h": 240
  }
}
```
