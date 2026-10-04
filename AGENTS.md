# AGENTS.md — Stanley API

Template ODG para APIs TypeScript. Copie este repositório e troque `APP_NAME`.
Não coloque regra de negócio do produto no template — só infraestrutura.

> **Estado temporário:** `@odg/http` ainda não foi publicado. A dependência está declarada como
> `^1.0.0` e resolvida por `bun link` a partir de `/Volumes/Projetos/ODGMono/packages/http`.
> **Não rode `bun install`** neste repo até o release, ou o link cai. Refazer o link:
> `cd <ODGMono>/packages/http && bun link` e depois `bun link @odg/http` aqui.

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
- Arquitetura ODG (Kernel/Container/Enums).
- **Anel ENTRY: `@odg/http`.** O pipeline HTTP é pacote, não código deste repo — ver abaixo.
- ORM: Drizzle + drizzle-kit (`src/database/schema` é a SSOT de schema).
- Contrato: oRPC (cliente tipado + OpenAPI).
- **Auth: nenhum.** O template nasce sem autenticação — ver "Auth" abaixo.
- Versões: **sempre a mais recente disponível**, inclusive beta (Postgres 19beta2).
  Única exceção: TypeScript fica na linha 6.x.

## Superfícies HTTP

| Rota | Protocolo | Corpo de erro | Consumidor |
| --- | --- | --- | --- |
| `/rpc/*` | oRPC nativo | frame nativo do oRPC | `@orpc/client` tipado |
| `/api/*` | REST/OpenAPI | exception estruturada | consumidores externos |
| `/api/openapi` | JSON spec | — | tooling |
| `/api/health` | readiness (banco, probe com timeout de 1 s) | 503 quando degradado | probe `readinessProbe` / compose |
| `/api/health/live` | liveness, sem I/O | — | probe `livenessProbe` |

Liveness nunca toca o banco: uma queda do Postgres tira os pods de rotação (readiness), não os
reinicia. Os dois probes, quando dão 200, ficam fora do access log.

### Shutdown

`Kernel.shutdown()`: `HttpServer.close()` → `DatabasePool.end()` → log final. O `close()` espera o
`stop()` drenar dentro de `timeout()` (`HTTP_SHUTDOWN_TIMEOUT`); se estourar **ou** falhar, o erro
vai para `detach` (logado) e o server é abortado com `stop(true)`. Pool: `DB_MAX_CONNECTIONS`,
`DB_CONNECT_TIMEOUT`, `DB_STATEMENT_TIMEOUT` (ms), `application_name` = `APP_NAME`.

### Contrato de resposta

- **Sucesso**: o payload do procedure, **cru**. Sem `success`, sem `data`.
- **Erro**: o shape `ExceptionObjectLoggerInterface` do `@odg/json-log`.
- **`APP_ENV=production` corta stack e caminhos** do corpo (`isVerbose`).
- **Correlação por header `x-request-id`**, nunca no corpo.
- `/rpc/*` fica de fora: o frame nativo do oRPC é o que o cliente tipado reconstrói como `ORPCError`.

## Anel ENTRY

```text
src/Http/
    HttpServer.ts       Bun.serve + composição do pipeline    (o que é decisão de deploy)
    context.ts          HttpContext + `base` do oRPC
    paths.ts            constantes de path que 2+ arquivos precisam concordar
    Routes/
        health.ts       show    → GET /health   ·   live → GET /health/live
        index.ts        barrel: uma linha `export * as <feature>` por feature
    index.ts            barrel
```

A divisão com `@odg/http` é por **quem decide**, não por tamanho. O pacote responde "como uma
request vira response" — correlação, contrato de erro, CORS, access log, roteamento — e isso é
idêntico em toda API ODG. Tudo que `HttpServer` decide não é: porta, hostname, tamanho máximo de
corpo, o que "fechar" significa, e quais procedures, handlers e origens esta API tem. Decisão de
deploy mora no deployável; pacote não abre servidor.

`HttpServer.create()` é o ponto de composição e o que a suíte dirige — o mesmo objeto que
`listen()` entrega ao runtime, sem porta e sem caminho paralelo.

### O que uma rota recebe

`HttpContext` carrega `requestId` e o `container` **daquela request** — um `RequestContainer`,
filho do container do processo (ver "Escopo por request" abaixo). A rota resolve o Service de que
precisa e traduz o resultado — nada além disso:

```typescript
const status = await context.container.get(ContainerName.HealthService).check();
```

Não existe `headers` no contexto: o `Request` cru é um binding (`ContainerName.Request`), e um
segundo caminho para o mesmo fato é exatamente o que deixa um Service continuar recebendo dado de
request por parâmetro.

"Sem regra de negócio no anel ENTRY" vale como **regra**, não como restrição de tipo: o Container
dá acesso a tudo, `Database` incluso. Rota que consulta o banco direto é revisão reprovada, não
erro de compilação.

### O router é o barrel, não um segundo registro

```typescript
// src/Http/Routes/health.ts
export const show = base
    .route({ method: "GET", path: healthPath })
    .output(healthOutputValidator)
    .handler(async ({ context }) => context.container.get(ContainerName.HealthService).check());
```

```typescript
// src/Http/Routes/index.ts        ← a única linha por feature
export * as health from "./health.js";
```

```typescript
// src/Http/HttpServer.ts
import * as Routes from "./Routes/index.js";

return new HttpPipeline({ logger, middlewares: [ /* ... */ new RpcMiddleware(Routes, { context }) ] });
```

**Não existe `export const router = { ... }` para manter em sincronia com a pasta.** Um namespace
import tem tipo, então o router continua totalmente estático e o `@orpc/client` mantém a inferência
ponta a ponta. Acrescentar uma feature é uma linha de barrel — a mesma linha que Service e Listener
já exigem.

O `exports["./router"]` do `package.json` aponta para `dist/Http/Routes/index.js`, então o consumidor
tipado importa o namespace: `import type * as AppRouter from "stanley-api/router"`.

Duas restrições vêm junto, e a segunda tem teste:

1. Nomes precisam ser únicos **dentro** da feature, não globalmente — é o namespace que separa.
2. **Um arquivo de rota exporta só procedures.** Um `export const algumaCoisa = "..."` no meio
   chegaria ao oRPC como se fosse rota; constante compartilhada vai para `src/Http/paths.ts`.
   `tests/unit/Http/router.test.ts` afirma que toda folha do router é procedure.

No protocolo nativo o caminho espelha a forma do router: `show` dentro do namespace `health` é
`/rpc/health/show`. Na superfície REST vale o `path` declarado na rota, `/api/health`.

### Por que não decorator

Foi avaliado e recusado — não reabrir sem argumento novo.

Não existe pacote para esta stack. `@orpc/nest` (1.15.0) é o oficial e resolve exatamente isso,
mas tem peer de `@nestjs/core`, `@nestjs/common`, `express`, `fastify` e `rxjs` — é adotar Nest
inteiro. `routing-controllers` e `@tsed/common` são Express/Koa; `tsoa` faz codegen em build time
mas gera rotas Express/Koa/Hapi; `@deepkit/http` traz compilador TS próprio; `hono-decorators` e
`elysia-decorators` são imaturos e presos a outro servidor. Fetch-native + oRPC + inversify: nada.

Construir daria certo — um decorator de método **pode** ser tipado para só aceitar a assinatura que
casa com o schema, então não haveria risco de o zod e o método divergirem. O que pesou contra foi o
custo: ~180 linhas de framework próprio em `@odg/http`, sendo a parte difícil o mapped type que
deriva o `AppRouter` das classes — e o modo de falha dele é um erro de tipo de 40 linhas que
ninguém lê. Com o router saindo do barrel, o ganho restante seria DI por construtor, que
`context.services` já cobre.

### Onde encaixa um concern transversal

| Concern | Onde |
| --- | --- |
| rate limit, allowlist de IP, maintenance mode, tracing | `middlewares`, nas opções em `HttpServer.create()` |
| autorização, tenancy, RBAC, moldar input | middleware oRPC (`base.use(...)`), que vê o contexto tipado |
| protocolo novo com prefixo próprio (webhook, upload) | `HttpHandlerInterface` em `handlers` |
| objeto por request (logger, requester com o trace id, usuário verificado) | binding no `RequestContainer`, constante ou `inSingletonScope()` |

Nenhum deles pede para editar o pipeline: é isso que faz o template escalar de dois para duzentos
procedures sem forkar `@odg/http`.

## Arquitetura ODG

Três anéis, dependências apontam só para dentro:
`ENTRY (Http/) → APP (app/) → CORE (Kernel/Configs/Interfaces/Validators)`.

- O entrypoint (`src/index.ts`) não decide nada. Ele cria o Container e chama `Kernel.boot()`.
- `ContainerName` / `ConfigName` são as únicas fontes de nome — nunca string solta.
- **Config nova nasce em quatro lugares:** `ConfigName`, `Config.ts`, `.env.example` e
  `tests/setup/bootstrap.ts`. O compose herda do `.env` e a CI só declara as `DB_*` que o
  `db:migrate` lê — não repita o valor em nenhum dos dois.
- Ordem ao criar uma classe gerenciada: **enum → `@types/ContainerInterface.d.ts` → barrel → classe**.
- O `Kernel` só pode injetar o que `Container.bindKernel` registrou. O que é bindado depois
  (`ConsoleLogger`, que depende de `APP_ENV`; `JSONLoggerPlugin`; `HttpServer`) se resolve em `boot()`.
- Infra/factory/lib (Config, Logger, DatabasePool, Database) é bind **manual** em `src/app/Container.ts`.
  O Container só **constrói**; listener de evento sobre essa infra (`pool.on("error")`) é
  registrado em `Kernel.boot()`. Script standalone que não dá `boot()` (seed) não tem o listener.
  Classe de domínio decorada — `HttpServer` incluso — é auto-registrada por `loadModule`.
- **Barrel exporta todo irmão da pasta**, inclusive subpasta com barrel próprio. Um irmão
  esquecido não é erro de tipo: a classe decorada simplesmente nunca é avaliada e o binding não
  existe em runtime (foi o que quebrou `db:seed` com `Seeders/index.js` fora de `database/index.ts`).
- Nada de estado `static`/global em Service.
- **Escopo por request é um Container filho: o `RequestContainer`** (`src/app/RequestContainer.ts`),
  criado pelo `HttpServer` a cada request — é o `context.container` da rota. Dado da request é
  **dependência**, não argumento: quem precisa dele injeta, e o filho entrega o daquela request.
  O filho binda só o que é da request (`Request`, `RequestId` e um `Logger` próprio, com os
  handlers do processo e `identifier` = `requestId`) e resolve todo o resto do pai. Um binding do
  filho nunca afeta o pai nem outra request. Num worker ou crawler a unidade é o job ou a execução:
  um filho por unidade.
- **Três tempos de vida, e cada um tem um lugar:**
  - `@ODGDecorators.injectable(Name, "Singleton")`: uma instância para o processo inteiro.
  - `@ODGDecorators.injectable(Name)`, sem escopo: uma instância **nova a cada injeção**. É o que
    usa quem injeta algo da request (resolvida pelo filho, recebe os objetos daquela request).
  - Binding no `RequestContainer`, constante ou `.inSingletonScope()`: **uma por request**,
    compartilhada por todas as classes daquela request. Num binding do filho, `inSingletonScope()`
    quer dizer uma vez por request; um `toDynamicValue` sem ele entrega um objeto diferente a cada
    classe (a identidade que uma aplica não chega na outra).
- **Classe que injeta algo do `RequestContainer` não pode ser `"Singleton"`**: construída pela
  primeira request que a resolvesse, ela ficaria com os objetos daquela request para sempre.
  `Container.warm()`, no fim do `setUp()`, constrói todo Singleton no root antes de existir
  request e derruba o boot com o nome de quem depende da request. `tests/unit/Containers/Wiring.test.ts`
  cobre o warm-up e prova que todo binding do filho é um por request.
- **Estado que precisa sobreviver à request** (cache, lock, single-flight) mora num Singleton;
  numa classe sem escopo ele some a cada injeção.
- **Singleton loga pelo logger do processo** (com o `identifier` do processo); quem precisa do
  logger da request fica sem escopo. O access log leva o `requestId` no contexto da linha.
- **Binding tardio** (um middleware publicando o usuário verificado) usa `rebind`, que é síncrono
  nesta versão do inversify: dois `bind` do mesmo nome no mesmo filho quebram o `get` com
  `Ambiguous bindings found`. Classe de rota pública não injeta um nome que só existe depois do auth.
- A factory de contexto é **síncrona**: binding do filho não lê Config. O valor é lido uma vez no
  `create()` e desce pelo construtor, como o `appName`.
- **Helper que devolve métodos é classe.** Um arquivo de helper expõe **um** helper. Factory que
  fecha sobre estado e devolve objeto com dois ou mais métodos (`return { decorate, preflight }`),
  ou que precisa de funções auxiliares que só existem para servi-lo, vira `class` com métodos
  `public`/`private`. Função usada em mais de um lugar é helper de verdade: continua função, mas
  mora em local compartilhado. Factory **isolada** que devolve um callable ou um handle de terceiro
  (`createDatabase`) não entra na regra.
- **Vários helpers de um mesmo contexto viram uma classe.** O gatilho não é a forma de um helper, é
  a **contagem por contexto**: quando 2+ funções, constantes ou tipos soltos existem para servir um
  único assunto (auth, login, billing), eles viram uma classe que centraliza tudo — mesmo que cada
  um, isolado, fosse exceção legítima da regra acima. O sinal decisivo é **um fato repetido em dois
  lugares que ninguém obriga a concordar**. O caso canônico foi o antigo `src/app/Factory/Auth.ts`
  — não existe mais no repo, a regra sim: ele nasceu de `createAuth` (APP) + `createAuthHandler`
  (ENTRY) + `authBasePath`, onde `BETTER_AUTH_URL` era lido em `Container` e outra vez no servidor,
  e o router importava o base path para reproduzir um match que o dono da constante sabia
  responder. A classe expõe as perguntas (`canHandle`, `handle`, `api`), não as peças — e é por
  isso que ela satisfaz `MiddlewareInterface` sem adaptador. A classe pode ficar fora do anel ENTRY
  mesmo falando `Request`/`Response` quando esse é o contrato nativo do SDK que ela possui. É
  exatamente o encaixe que a seção "Auth" descreve para quem for plugar um SDK de volta.
- **Particionar por responsabilidade, não por tamanho.** Uma classe responde **uma** pergunta.
  Quando um subsistema com vocabulário próprio (constantes que só ele lê), auxiliares próprios ou
  ritmo de crescimento próprio aparece dentro de uma classe estável, ele sai para a classe dele —
  mesmo que o arquivo ainda seja curto. `@odg/http` é o exemplo levado a sério: `HttpPipeline`
  (transversais), `HttpRouter` (quem atende), `ExceptionSerializer`, `CorsPolicy`, `AccessLog`.
  O host constrói e compõe; não mete a mão dentro dos colaboradores.
- **Construção assíncrona é `new` + `init()`, não `static async create()`.** O construtor é público
  e faz tudo que é síncrono; o que precisa de `await` vai para um método de ciclo de vida que o
  host chama na linha seguinte — é o padrão de `Container.setUp()`, `Kernel.init()` e
  `ProcessKernel.register()`. Construtor `private` fica proibido: fecha a classe para o Container e
  para o teste. **Melhor ainda é não precisar:** o anel ENTRY não tem nenhum `init()` — `create()`
  é um método comum, chamado quando se quer o pipeline, e o documento OpenAPI é gerado sob demanda.
- **Constante no menor escopo que a lê.** Lida por um método: `const` dentro do método. Lida por
  2+ métodos da classe, ou em caminho quente (`Set` de lookup, regex compilada): `private static
  readonly`. Lida por 2+ arquivos: export compartilhado. `const` de módulo que só uma classe do
  arquivo lê é violação.
- **Status HTTP vem de pacote.** O que a regra proíbe é **digitar o número**: `= 404` é violação
  como literal solto, como `const` e como campo. `private readonly defaultStatus =
  httpStatus.BAD_REQUEST` é correto — onde guardar segue a regra de escopo acima. O pacote padrão é
  `http-status`; ele **não** é mais dependência direta deste repo (quem precisa do número é o
  pipeline, e ele mora em `@odg/http`), então adicione-o explicitamente ao primeiro `src/` que
  precisar e não troque por outro pacote. Código fora do padrão, que pacote nenhum publica, pode
  ser literal nomeado.

### Auth

**O template não tem auth.** Nasceu com better-auth e foi removido: prender o template a um SDK
custava 57 arquivos para tirar (medido no Bifrost-Novo), e nenhum dos dois projetos reais que o
usariam queria aquele SDK — um precisa de JWT/Microsoft, o outro de rota aberta. Autenticação é
decisão de produto, não de infraestrutura.

O que o template deixa pronto é o **encaixe**, e ele já foi exercitado das duas formas:

| Forma de auth | Onde entra |
| --- | --- |
| SDK que fala `Request`/`Response` e tem prefixo próprio (better-auth, Clerk) | uma classe que implementa `MiddlewareInterface`, bindada em `Container`, e **uma linha** no array de `HttpServer.create()` — antes do transporte `/api`, que senão engole o prefixo |
| Bearer/JWT verificado por procedure | um `AuthService` Singleton + um middleware oRPC (`base.use(...)`), que enxerga o contexto tipado e publica o chamador |

Em ambos os casos, o que varia por request (o usuário verificado) vira binding no
`RequestContainer` (`rebind`), não parâmetro de método — é para isso que o filho existe.

`WEB_URL` continua obrigatório: é a origem do CORS, não era do auth.

### Exceções

`@odg/http` exporta `HttpException` (abstract, com `statusCode`) e `NotFoundException`. Exceção de
domínio deste repo estende `HttpException` e mora em `src/Exceptions/` — pasta que **não existe
hoje**, porque o template não tem nenhuma. Criar a pasta implica criar o barrel e o alias
`#exceptions` em `package.json#imports` **e** `tsconfig#paths`.

### Seeders

`src/database/DatabaseSeeder.ts` é o registry. Um seeder popula **dado mínimo inicial** e é idempotente.
Registrar um novo = criar a classe, adicioná-la à lista **e ao barrel de `Seeders/`**.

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

1. **`tsconfig#extends` deve usar caminho relativo** (`./node_modules/@odg/tsconfig/...`), não package specifier.
2. Conexão de banco é em campos separados (`DB_HOST` / `DB_PORT` / …), nunca uma `DATABASE_URL`.
3. `ContainerInterface` não deve tipar um binding como união (`Logger | LoggerInterface`).
4. Script standalone precisa de fallback `console.error` no catch.
5. Postgres 18+ monta em `/var/lib/postgresql`, não `/var/lib/postgresql/data`.
6. **`src/database/schema/index.ts` nasce vazio**, e por isso `src/database/index.ts` **não** o
   reexporta — barrel de módulo sem export nomeado é erro de lint. Com a primeira tabela, some a
   linha `export * from "./schema/index.js";` de volta ao barrel. `Container` alcança o namespace
   direto, então nada mais depende dessa linha.
7. O procedure `health` é o contrato mínimo do template — recurso de domínio entra como procedure
   novo, seguindo a receita de três arquivos acima.
8. **`coverage.include` é obrigatório** em `vite.config.mts`. Sem ele, uma dependência linkada
   (`bun link`) resolve para o caminho real, fora de `node_modules/`, o exclude padrão não pega, e
   o istanbul instrumenta o pacote inteiro — a suíte foi de 6s para 15min por causa disso.
9. **Rodar um projeto do Vitest isolado não bate os thresholds** do repo todo, por isso
   `test:unit` e `test:integration` desligam a cobertura; ela vale no `test`.
10. **`exports["./router"]` aponta para `Routes/index.js`.** Renomear ou mover essa pasta quebra
    o cliente tipado de todo consumidor, em silêncio — o `package.json` é o único lugar que sabe.

## Escopo do template

Sem CRUD de domínio, sem RBAC, sem multi-tenancy. Isolamento entre clientes, se existir, é **uma
instância e um banco por cliente** — não reintroduza `tenant_id` incrementalmente sem decisão
explícita.
