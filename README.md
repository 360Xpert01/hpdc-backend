# hpdc-cert-backend

Backend API for the HPDC certificate verification platform. Bilingual ar/en service that powers public certificate verification, the registry, the company/individual dashboards, and the admin panel.

Scaffolded from [`../node-boiler-plate/`](../node-boiler-plate). The architecture, conventions, and DI naming contract are documented in the workspace [`CLAUDE.md`](../CLAUDE.md) — read that first.

## Quick start

This project is wired to the `perpetua-core-dev-*` Docker containers via `.env.development`:

```bash
# 1. (one-time) create the DB
docker exec perpetua-core-dev-postgres-1 psql -U user -d postgres -c "CREATE DATABASE hpdc_cert_db;"

# 2. point the env at it (default in .env.development uses boilerplate_db — change to hpdc_cert_db)

# 3. install + boot
nvm use 22
npm install
node src/server.js
```

The server listens on `:7001` (HTTP) and `:50061` (gRPC) — port 7000 is held by macOS AirPlay Receiver, 50051 is often held by other dev tools.

## Endpoints

- `http://localhost:7001/api/v1/...` — domain APIs (auth, users, certificates, applications)
- `http://localhost:7001/documentation` — Swagger UI
- `http://localhost:7001/health/live` — liveness
- `http://localhost:7001/metrics` — Prometheus

## Project conventions

Strict layered flow — never skip a layer:

```
Edge (HTTP / gRPC / Socket.io) → Mediator → Service → Repository → Model
```

To add a new module (e.g. `certificate`), use the [`scaffold-be-module`](../.claude/skills/scaffold-be-module/SKILL.md) skill or invoke the [`backend-dev`](../.claude/agents/backend-dev.md) agent. Both know the conventions cold.

## Source of truth

- Domain spec: [`../HPDC-CERT-SPEC.md`](../HPDC-CERT-SPEC.md) — produced by the `architect` agent from the original Express+Drizzle+Clerk app.
- Boilerplate conventions: [`../CLAUDE.md`](../CLAUDE.md).
- OWASP coverage: invoke the [`security-audit`](../.claude/skills/security-audit/SKILL.md) skill before each release.
