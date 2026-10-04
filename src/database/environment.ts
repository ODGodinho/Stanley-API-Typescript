import { InvalidArgumentException } from "@odg/exception";

import { configValidator } from "#configs";
import { ConfigName } from "#enums";

export interface DatabaseConnection {
    host: string;
    port: number;
    user: string;
    password: string;
    database: string;
    ssl: boolean;
}

export function databaseConnectionFromEnvironment(): DatabaseConnection {
    const databaseEnvironmentValidator = configValidator.pick({
        [ConfigName.DB_HOST]: true,
        [ConfigName.DB_PORT]: true,
        [ConfigName.DB_USER]: true,
        [ConfigName.DB_PASSWORD]: true,
        [ConfigName.DB_NAME]: true,
        [ConfigName.DB_SSL_ENABLED]: true,
    });

    // eslint-disable-next-line n/no-process-env -- CLI script outside the Container/Config boot chain
    const parsed = databaseEnvironmentValidator.safeParse(process.env);

    if (!parsed.success) {
        const [ issue ] = parsed.error.issues;

        throw new InvalidArgumentException(`${issue.path.join(".")}: ${issue.message}`);
    }

    return {
        host: parsed.data.DB_HOST,
        port: parsed.data.DB_PORT,
        user: parsed.data.DB_USER,
        password: parsed.data.DB_PASSWORD,
        database: parsed.data.DB_NAME,
        ssl: parsed.data.DB_SSL_ENABLED,
    };
}
