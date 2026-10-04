import "reflect-metadata";

import { ConfigName } from "#enums";

/*
 * No test binds a socket: the Kernel test mocks `HttpServer.listen`, and every other case calls
 * `HttpServer.create()` and drives the pipeline with a `Request`. The port is here only because
 * `Config` validates it at boot, and it deliberately differs from the dev port so a fixture can
 * never be mistaken for the running app.
 */
const testHttpPort = "34333";

/**
 * Test defaults, also reused by `Config.test.ts` as its valid-environment fixture — one map
 * instead of two copies of the same key set drifting apart.
 */
export const testEnvironmentDefaults: Record<ConfigName, string> = {
    [ConfigName.APP_NAME]: "Stanley API Test",
    [ConfigName.APP_ENV]: "test",
    [ConfigName.HTTP_PORT]: testHttpPort,
    [ConfigName.HTTP_IDLE_TIMEOUT]: "30000",
    [ConfigName.HTTP_SHUTDOWN_TIMEOUT]: "20000",
    [ConfigName.DB_HOST]: "localhost",
    [ConfigName.DB_PORT]: "5433",
    [ConfigName.DB_USER]: "stanley",
    [ConfigName.DB_PASSWORD]: "stanley",
    [ConfigName.DB_NAME]: "stanley",
    [ConfigName.DB_SSL_ENABLED]: "false",
    [ConfigName.DB_MAX_CONNECTIONS]: "10",
    [ConfigName.DB_CONNECT_TIMEOUT]: "5000",
    [ConfigName.DB_STATEMENT_TIMEOUT]: "30000",
    [ConfigName.WEB_URL]: "http://localhost:5173",
};

export function applyTestEnvironment(): void {
    for (const [ key, value ] of Object.entries(testEnvironmentDefaults)) {
        process.env[key] ??= value;
    }
}
