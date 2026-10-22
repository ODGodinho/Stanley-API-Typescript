<h1 align="center">
    <a href="https://github.com/ODGodinho">
        <img
            src="https://raw.githubusercontent.com/ODGodinho/Stanley-TheTemplate/main/public/images/Stanley.jpg"
            alt="Stanley Imagem" width="500"
        />
    </a>
    <br />
    Stanley API — ODG template for TypeScript APIs
    <br />
</h1>

<h4 align="center">Kernel / Container / @odg/http / oRPC / Drizzle 📦!</h4>

<p align="center">

[![codecov](https://codecov.io/gh/ODGodinho/Stanley-API-Typescript/branch/main/graph/badge.svg)](https://codecov.io/gh/ODGodinho/Stanley-API-Typescript)
[![Stargazers](https://img.shields.io/github/stars/ODGodinho/Stanley-API-Typescript?color=F430A4)](https://github.com/ODGodinho/Stanley-API-Typescript/stargazers)
[![Made by ODGodinho](https://img.shields.io/badge/made%20by-ODGodinho-%2304A361)](https://www.linkedin.com/in/victor-alves-odgodinho/)
[![License](https://img.shields.io/badge/license-MIT-brightgreen)](https://opensource.org/licenses/MIT)

</p>

# Table of Contents

- [🎇 What you get](#-what-you-get)
- [📁 Requirements](#-requirements)
- [⏩ Get Started](#-get-started)
- [🧭 ODG skill](#-odg-skill)
- [🧱 Your first endpoint](#-your-first-endpoint)
- [📍 HTTP surfaces](#-http-surfaces)
- [🔐 Auth](#-auth)
- [🧪 Scripts](#-scripts)

---

## 🎇 What you get

A ready-to-run HTTP API on the ODG architecture (Kernel / Container / Services), with only
infrastructure inside — no product business rules:

- **HTTP pipeline from [`@odg/http`](https://github.com/ODGodinho/ODGMono/tree/main/packages/http)**:
  request id correlation, error contract, CORS, access log and routing. This repo only composes it
  in `src/Http/HttpServer.ts`.
- **Two contracts from one router**: `/rpc` (oRPC native, typed client) and `/api` (REST + OpenAPI).
- **Drizzle + Postgres**, schema in `src/database/schema` (empty on a fresh copy), migrations and seeders.
- **Health probes**: `GET /api/health` (readiness, checks the database) and `GET /api/health/live` (liveness).
- **Graceful shutdown** bounded by `HTTP_SHUTDOWN_TIMEOUT`, then the database pool closes.
- **Per-request container**: each request gets its own child container for request-scoped data.
- **No auth** on purpose — see [Auth](#-auth).

## 📁 Requirements

- [Bun](https://bun.com) 1.4.2 or later
- Docker (optional — Postgres and the API via `docker compose`)

## ⏩ Get Started

1. Click **Use this template** on GitHub and clone your new repository.
2. Set your app name in `.env` (`APP_NAME`) and in `package.json` (`name`).
3. Install and run:

```bash
cp .env.example .env
bun install
docker compose up -d postgres
bun run db:migrate
bun run db:seed
bun run dev
```

Check it is alive:

```bash
curl http://localhost:3333/api/health
```

> Use the `HTTP_PORT` from your `.env` if you changed it.

Prefer running everything in Docker?

```bash
cp .env.example .env
docker compose up --build
docker compose exec api bun run db:migrate
docker compose exec api bun run db:seed
```

Seeded dev login (change it in `.env`): `dev@example.com` / `dev-password-123`.

## 🧭 ODG skill

The ODG skill teaches your coding assistant the conventions this template follows (rings,
Container wiring, routes, configs, tests), so it scaffolds and reviews code the ODG way. Install it
once in your machine:

```bash
bun x skills add ODGodinho/ODGMono --skill odg
```

Project-specific rules live in `AGENTS.md`; the skill covers everything shared across ODG projects.

## 🧱 Your first endpoint

Use the ODG CLI — it creates the files, wires the Container and adds the test:

```bash
bun odg make:route invoice --service
```

That generates the route, its validator and interface, an `InvoiceService` and the barrel lines.
Routes only call Services; business logic goes in the Service.

Other generators:

```bash
bun odg make:service Billing         # a Service (+ --request if it needs request data)
bun odg make:middleware RateLimit    # an HTTP middleware (add it to HttpServer.create() yourself)
bun odg make:config ReportTimeout    # a new config key
```

## 📍 HTTP surfaces

| Route | Protocol | Consumer |
| --- | --- | --- |
| `/rpc/*` | oRPC native | typed `@orpc/client` |
| `/api/*` | REST / OpenAPI | any HTTP client |
| `/api/openapi` | JSON spec | tooling (Swagger, codegen) |
| `/api/health` | readiness (503 when degraded) | orchestrator probes |
| `/api/health/live` | liveness | orchestrator probes |

- Success responses are the payload itself, without a wrapper.
- Errors on `/api` use the `@odg/json-log` exception shape; `APP_ENV=production` hides stack traces.
- Every response carries an `x-request-id` header.

Typed client in another project:

```typescript
import type * as AppRouter from "stanley-api-typescript/router";
```

## 🔐 Auth

The template ships without authentication — it is a product decision. Plug yours in one of two ways:

| Your auth | Where it goes |
| --- | --- |
| An SDK that handles its own routes (better-auth, Clerk, …) | a middleware class, added to the `HttpServer.create()` array **before** the `/api` transport |
| A bearer token / JWT checked per procedure | an `AuthService` + an oRPC middleware (`base.use(...)`) |

`CORS_ORIGINS` is optional — a JSON array of browser origins, or `["*"]`. Omit it and CORS is not mounted.

## 🧪 Scripts

```bash
bun run dev               # API with watch
bun run build             # compile to dist/
bun run start             # run dist/
bun run test              # unit tests + coverage
bun run test:integration  # integration tests (needs Postgres)
bun run tsc:check         # type check
bun run lint              # ESLint ODG
bun run db:generate       # new migration from the schema
bun run db:migrate        # apply migrations
bun run db:seed           # seed (db:seed:down to revert)
```
