import { InvalidArgumentException } from "@odg/exception";
import {
    afterEach,
    describe,
    expect,
    test,
} from "vitest";

import { databaseConnectionFromEnvironment } from "#database";

const databaseKeys = [
    "DB_HOST",
    "DB_PORT",
    "DB_USER",
    "DB_PASSWORD",
    "DB_NAME",
    "DB_SSL_ENABLED",
] as const;

const originalEnvironment = Object.fromEntries(
    databaseKeys.map((key) => [ key, process.env[key] ]),
);

function assignEnvironment(key: string, value: string | undefined): void {
    if (value === undefined) {
        // eslint-disable-next-line @typescript-eslint/no-dynamic-delete -- restoring an env key the fixture created
        delete process.env[key];

        return;
    }

    process.env[key] = value;
}

afterEach(() => {
    for (const key of databaseKeys) {
        assignEnvironment(key, originalEnvironment[key]);
    }
});

function setDatabaseEnvironment(): void {
    assignEnvironment("DB_HOST", "localhost");
    assignEnvironment("DB_PORT", "5433");
    assignEnvironment("DB_USER", "stanley");
    assignEnvironment("DB_PASSWORD", "stanley");
    assignEnvironment("DB_NAME", "stanley");
    assignEnvironment("DB_SSL_ENABLED", "false");
}

describe("databaseConnectionFromEnvironment", () => {
    test("builds discrete connection fields from DB_* keys", () => {
        setDatabaseEnvironment();

        expect(databaseConnectionFromEnvironment()).toEqual({
            host: "localhost",
            port: 5433,
            user: "stanley",
            password: "stanley",
            database: "stanley",
            ssl: false,
        });
    });

    /*
     * These used to test `isEnvironmentFlagEnabled` / `parseEnvironmentPort` directly. Those
     * helpers restated rules `configValidator` already owned, so the assertions moved to the entry
     * point — which now proves the CLI path enforces the very same schema the Container does.
     */
    test.each([
        [ "DB_SSL_ENABLED", "yes" ],
        [ "DB_PORT", "99999" ],
        [ "DB_PASSWORD", "" ],
    ])("rejects an invalid %s exactly as the API boot does", (key, value) => {
        setDatabaseEnvironment();
        assignEnvironment(key, value);

        expect(() => databaseConnectionFromEnvironment()).toThrow(InvalidArgumentException);
    });
});
