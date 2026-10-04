import { describe, expect, test } from "vitest";

import { configValidator } from "#configs";
import { ConfigName } from "#enums";

import { testEnvironmentDefaults as validEnvironment } from "../../setup/bootstrap.js";

function parseWithout(key: keyof typeof validEnvironment): ReturnType<typeof configValidator.safeParse> {
    const environment = Object.fromEntries(
        Object.entries(validEnvironment).filter(([ name ]) => name !== (key as string)),
    );

    return configValidator.safeParse(environment);
}

describe("Config validator", () => {
    test("fails clearly when required keys are missing", () => {
        const result = configValidator.safeParse({});

        expect(result.success).toBe(false);

        const paths = result.error?.issues.flatMap((issue) => issue.path);

        expect(paths).toContain("HTTP_PORT");
        expect(paths).toContain("DB_HOST");
        expect(paths).toContain("APP_ENV");
    });

    test("accepts a valid environment and coerces HTTP_PORT to a number", () => {
        const result = configValidator.safeParse(validEnvironment);

        expect(result.success).toBe(true);
        expect(result.data?.HTTP_PORT).toBe(Number(validEnvironment.HTTP_PORT));
    });

    test("requires APP_NAME instead of masking it as nullish", () => {
        expect(parseWithout(ConfigName.APP_NAME).success).toBe(false);
    });

    test("rejects a port outside the valid TCP range", () => {
        const tooHigh = configValidator.safeParse({ ...validEnvironment, HTTP_PORT: "70000" });
        const tooLow = configValidator.safeParse({ ...validEnvironment, HTTP_PORT: "0" });

        expect(tooHigh.success).toBe(false);
        expect(tooLow.success).toBe(false);
    });

    test("accepts HTTP_IDLE_TIMEOUT up to Bun's 255 s cap and rejects above it", () => {
        const valid = configValidator.safeParse({ ...validEnvironment, HTTP_IDLE_TIMEOUT: "255000" });
        const tooHigh = configValidator.safeParse({ ...validEnvironment, HTTP_IDLE_TIMEOUT: "255001" });

        expect(valid.success).toBe(true);
        expect(valid.data?.HTTP_IDLE_TIMEOUT).toBe(255_000);
        expect(tooHigh.success).toBe(false);
    });

    test("rejects an APP_ENV outside the known environments", () => {
        const result = configValidator.safeParse({ ...validEnvironment, APP_ENV: "staging" });

        expect(result.success).toBe(false);
    });

    test("rejects a URL with a trailing slash", () => {
        const result = configValidator.safeParse({ ...validEnvironment, WEB_URL: "http://localhost:5173/" });

        expect(result.success).toBe(false);
        expect(result.error?.issues.flatMap((issue) => issue.path)).toContain("WEB_URL");
    });

    test("rejects a DB_PORT outside the valid TCP range", () => {
        const result = configValidator.safeParse({ ...validEnvironment, DB_PORT: "99999" });

        expect(result.success).toBe(false);
    });

    test("coerces DB_SSL_ENABLED from its string form", () => {
        const enabled = configValidator.safeParse({ ...validEnvironment, DB_SSL_ENABLED: "true" });
        const disabled = configValidator.safeParse({ ...validEnvironment, DB_SSL_ENABLED: "false" });

        expect(enabled.success).toBe(true);
        expect(enabled.data?.DB_SSL_ENABLED).toBe(true);
        expect(disabled.success).toBe(true);
        expect(disabled.data?.DB_SSL_ENABLED).toBe(false);
    });

    test("rejects a DB_SSL_ENABLED value that is not true or false", () => {
        const result = configValidator.safeParse({ ...validEnvironment, DB_SSL_ENABLED: "yes" });

        expect(result.success).toBe(false);
        expect(result.error?.issues.flatMap((issue) => issue.path)).toContain("DB_SSL_ENABLED");
    });
});
