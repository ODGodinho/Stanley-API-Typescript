import * as zod from "zod";

import { ConfigName } from "#enums";
import { CustomValidator } from "#validators";

// Bun caps `idleTimeout` at 255 s; the config is in ms.
const maxIdleTimeoutMs = 255_000;

const trailingSlashError = { error: "must not end with /" };

function hasNoTrailingSlash(value: string): boolean {
    return !value.endsWith("/");
}

export const configValidator = zod.object({
    [ConfigName.APP_NAME]: zod.string().trim().min(1),
    [ConfigName.APP_ENV]: zod.enum([ "development", "test", "production" ]),
    [ConfigName.HTTP_PORT]: CustomValidator.zodTcpPort(),
    [ConfigName.HTTP_IDLE_TIMEOUT]: zod.coerce.number().int().positive().max(maxIdleTimeoutMs),
    [ConfigName.HTTP_SHUTDOWN_TIMEOUT]: zod.coerce.number().int().positive(),
    [ConfigName.DB_HOST]: zod.string().trim().min(1),
    [ConfigName.DB_PORT]: CustomValidator.zodTcpPort(),
    [ConfigName.DB_USER]: zod.string().trim().min(1),
    [ConfigName.DB_PASSWORD]: zod.string().trim().min(1),
    [ConfigName.DB_NAME]: zod.string().trim().min(1),
    [ConfigName.DB_SSL_ENABLED]: CustomValidator.zodStringToBoolean(),
    [ConfigName.DB_MAX_CONNECTIONS]: zod.coerce.number().int().positive(),
    [ConfigName.DB_CONNECT_TIMEOUT]: zod.coerce.number().int().positive(),
    [ConfigName.DB_STATEMENT_TIMEOUT]: zod.coerce.number().int().positive(),
    [ConfigName.WEB_URL]: zod.url().refine(hasNoTrailingSlash, trailingSlashError),
});

export type ConfigType = zod.infer<typeof configValidator>;
