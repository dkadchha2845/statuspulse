# StatusPulse

Uptime and API health monitoring for small teams, built with the MERN stack
(MongoDB, Express.js, React.js, Node.js).

> 🚧 Work in progress — the full README (features, screenshots, demo, Code0 usage) is
> written at the end of development.

## Docs

- [Product plan](docs/PLAN.md) — problem, features, workflows, validation rules
- [Architecture](docs/ARCHITECTURE.md) — structure, data model, scheduler, auth
- [API reference](docs/API.md)
- [Code0 usage log](docs/CODE0_LOG.md)

## Quick start

Requirements: Node.js 22.9+ and a MongoDB connection string (e.g. a free MongoDB Atlas cluster).

```bash
npm run install:all              # installs root, server and client dependencies
cp server/.env.example server/.env   # then fill in MONGODB_URI and JWT_SECRET
npm run dev                      # API on :5050, React app on http://localhost:5173
```

```bash
npm test     # server + client tests
npm run lint # ESLint for both
```
