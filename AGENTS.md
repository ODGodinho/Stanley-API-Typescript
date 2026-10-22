# AGENTS.md — Stanley API

Template ODG para APIs TypeScript. Copie este repositório e troque `APP_NAME`.
Não coloque regra de negócio do produto no template — só infraestrutura.

Arquitetura, anel ENTRY, `RequestContainer`, rotas, configs, helpers, constantes e status HTTP
seguem a skill `odg` (`references/architecture.md`, `conventions.md`, `runtimes/api.md`). Este
arquivo guarda só o que é deste repositório.

## Comandos

```bash
docker compose up            # postgres + api (nao migra nem semeia: veja db:migrate abaixo)
docker compose up --build    # idem, reconstruindo a imagem
docker compose down          # derruba          (down -v zera o banco)
docker compose logs -f api   # logs da API
bun run dev                  # API no host (postgres no docker ou local)
bun run lint                 # ESLint ODG
bun run tsc:check            # tsc --noEmit
bun run test                 # Vitest unit + cobertura
bun run test:integration     # Vitest integration (exige Postgres; carrega .env)
bun run db:migrate           # drizzle-kit migrate
bun run db:seed              # DatabaseSeeder.runUp()  (--down / db:seed:down para reverter)
```

Credencial de dev semeada (`.env.example`): `dev@example.com` / `dev-password-123`.

O compose não fixa `name:`: o projeto (e o prefixo do volume do banco) vem da pasta, então duas cópias
do template não dividem containers nem banco. O `api` lê o `.env` por `env_file`; o `environment:`
só sobrescreve o que muda dentro da rede (`DB_HOST`, `DB_PORT`) e fixa `HTTP_PORT` na porta publicada.

## Stack

- Bun (runtime) + TypeScript 6.x.
- Anel ENTRY: `@odg/http` + oRPC (cliente tipado + OpenAPI).
- ORM: Drizzle + drizzle-kit (`src/database/schema` é a SSOT de schema).
- **Auth: nenhum** (decisão de produto; encaixe descrito na skill).
- Versões: **sempre a mais recente disponível**, inclusive beta (Postgres 19beta2).
  Única exceção: TypeScript fica na linha 6.x.

## Particularidades deste repo

- `/api/health` e `/api/health/live`, quando dão 200, ficam fora do access log.
- No protocolo nativo o caminho espelha o router: `show` em `health` é `/rpc/health/show`; na
  superfície REST vale o `path` declarado na rota (`/api/health`).
- `tests/unit/Http/router.test.ts` afirma que toda folha do router é procedure.
- `tests/unit/Containers/Wiring.test.ts` cobre o `Container.warm()` e prova que todo binding do
  filho é um por request.
- Pool: `DB_MAX_CONNECTIONS`, `DB_CONNECT_TIMEOUT`, `DB_STATEMENT_TIMEOUT` (ms),
  `application_name` = `APP_NAME`.
- Bindados depois de `bindKernel` (resolvidos em `boot()`, não injetáveis no `Kernel`):
  `ConsoleLogger` (depende de `APP_ENV`), `JSONLoggerPlugin`, `HttpServer`.
- Config nova: o dummy de teste vai em `tests/setup/bootstrap.ts`. O compose herda do `.env` e a
  CI só declara as `DB_*` que o `db:migrate` lê — não repita o valor em nenhum dos dois.
- Nada de estado `static`/global em Service.
- `http-status` **não** é dependência direta deste repo (o pipeline mora em `@odg/http`):
  adicione-o explicitamente ao primeiro `src/` que precisar.
- `CORS_ORIGINS` é opcional: JSON array de origens, ou `["*"]`. Sem a chave, o `CorsMiddleware`
  não é montado.
- `src/Exceptions/` não existe hoje; criá-la implica barrel + alias `#exceptions`.

### Postgres → MySQL

O dialeto mora em `src/app/Container.ts` (bindings de `DatabasePool`/`Database`),
`DatabaseInterface.ts` e `@types/ContainerInterface.d.ts` (tipos) e `helpers.ts` (schema). Trocar:

1. Deps: saem `pg`/`@types/pg`, entra `mysql2`.
2. `Container.ts`: `drizzle-orm/mysql2` + `createPool` do `mysql2/promise`.
3. `DatabaseInterface.ts` e `ContainerInterface.d.ts`: `MySql2Database` e o `Pool` do `mysql2/promise`.
4. `helpers.ts`: `mysql-core`, sem `withTimezone`. `drizzle.config.ts`: `dialect: "mysql"`.
5. Compose e CI: imagem MySQL, porta 3306, healthcheck `mysqladmin ping`.
6. Diferenças: sem `RETURNING` (use `$returningId()`); `ssl` do mysql2 é objeto, não boolean;
   não há `statement_timeout` (em SELECT, `MAX_EXECUTION_TIME`); o `error` do pool se comporta
   diferente — revise o listener em `Kernel.registerEvents`.
7. Banco que já existe: `drizzle-kit pull` gera o schema.

## Armadilhas

1. Script standalone precisa de fallback `console.error` no catch.
2. Postgres 18+ monta em `/var/lib/postgresql`, não `/var/lib/postgresql/data`.
3. **Rodar um projeto do Vitest isolado não bate os thresholds** do repo todo, por isso
   `test:unit` e `test:integration` desligam a cobertura; ela vale no `test`.

## Escopo do template

Sem CRUD de domínio, sem RBAC, sem multi-tenancy. Isolamento entre clientes, se existir, é **uma
instância e um banco por cliente** — não reintroduza `tenant_id` incrementalmente sem decisão
explícita.
