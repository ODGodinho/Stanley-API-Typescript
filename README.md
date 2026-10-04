<h1 align="center">
    <a href="https://github.com/ODGodinho">
        <img
            src="https://raw.githubusercontent.com/ODGodinho/Stanley-TheTemplate/main/public/images/Stanley.jpg"
            alt="Stanley Imagem" width="500"
        />
    </a>
    <br />
    Stanley API — Template ODG para APIs TypeScript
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
- [📁 Dependencies](#-dependencies)
- [⏩ Get Started](#-get-started)
- [📍 HTTP surfaces](#-http-surfaces)
- [🔐 Auth](#-auth)
- [🧪 Test](#-test)

---

## 🎇 What you get

ODG architecture (three rings: ENTRY → APP → CORE) already wired as a **process that stays up**:

- The whole HTTP pipeline is [`@odg/http`](https://github.com/ODGodinho/ODGMono/tree/main/packages/http): correlation, error contract, CORS, access log, routing. This repo declares the *composition* — one options object in `src/app/Container.ts` — not the plumbing
- Dual contract: `/rpc` (oRPC native) and `/api` (REST/OpenAPI)
- Drizzle + Postgres (schema in `src/database/schema`, empty on a fresh copy)
- `GET /api/health` (readiness: database probe with a 1 s timeout, 503 when degraded) and `GET /api/health/live` (liveness, no I/O)
- Graceful shutdown: `stop()` bounded by `HTTP_SHUTDOWN_TIMEOUT` (aborted and logged if it fails or times out), then the pool ends
- Pool limits from `DB_MAX_CONNECTIONS`, `DB_CONNECT_TIMEOUT`, `DB_STATEMENT_TIMEOUT`
- **No auth.** Authentication is a product decision; the template ships the socket, not the SDK — see [Auth](#-auth)

`src/Http/` is four files: the procedures, and the context they receive. A procedure can reach
**Services only** — `Database` and `Config` are not in the context, and the compiler is what
enforces it.

Adding an endpoint is three files: a validator (schema + its inferred type), a Service (+ enum,
`ContainerInterface`, barrel), and a route. Nothing in `Container.ts`.

There is **no product business rule** in this repo. Seed identity, `APP_NAME` and CORS origin come from `.env`.

## 📁 Dependencies

- [Bun](https://bun.com) 1.4.2 or later
- Docker (optional, for Postgres 19beta2 + the API)
- [ODG TsConfig](https://github.com/ODGodinho/tsconfig)

## ⏩ Get Started

### Use this template

Click **Use this template**, clone, then:

```bash
cp .env.example .env
bun install
docker compose up -d postgres
bun run db:migrate
bun run db:seed
bun run dev
```

Seeded login (change in `.env`): `dev@example.com` / `dev-password-123`.

Full stack in Docker:

```bash
cp .env.example .env
docker compose up --build
```

Then `docker compose exec api bun run db:migrate` and `docker compose exec api bun run db:seed`.

## 📍 HTTP surfaces

| Route | Protocol | Consumer |
| --- | --- | --- |
| `/rpc/*` | oRPC native | typed `@orpc/client` (`export "./router"`) |
| `/api/*` | REST / OpenAPI | external HTTP clients |
| `/api/openapi` | JSON spec | tooling |

Success responses are the procedure payload, unwrapped. Errors on `/api` use the `@odg/json-log` exception shape. Correlation is the `x-request-id` header.

Where a cross-cutting concern goes:

| Concern | Where |
| --- | --- |
| rate limit, IP allowlist, maintenance mode, tracing | `middlewares` on the server options |
| authorization, tenancy, RBAC | oRPC middleware (`base.use(...)`) — it sees the typed context |
| a new protocol on its own prefix | an `HttpHandlerInterface` in `handlers` |

## 🔐 Auth

The template has none, on purpose. It shipped with better-auth once; removing it cost 57 files in
the first real project built on this template, and neither of the two projects that wanted the
template wanted that SDK. Pick yours and plug it into one of the two sockets that are already here:

| Your auth | Where it goes |
| --- | --- |
| An SDK that speaks `Request`/`Response` under its own prefix (better-auth, Clerk, …) | a class implementing `MiddlewareInterface`, bound in `Container.ts`, and **one line** in the `HttpServer.create()` middleware array — placed before the `/api` transport, which would otherwise swallow the prefix |
| A bearer token verified per procedure | a Singleton `AuthService` plus an oRPC middleware (`base.use(...)`), which sees the typed context |

Either way the verified caller becomes a binding on the request's `RequestContainer`, not a
parameter threaded through every method. `WEB_URL` stays required — it is the CORS origin.

Conventions for agents: see `AGENTS.md`.

## 🧪 Test

```bash
bun run test              # unit
bun run test:integration  # needs Postgres on DB_* (see .env.example)
bun run tsc:check
bun run lint
```
