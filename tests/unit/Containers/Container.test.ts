import type { ContainerInterface } from "#types";
import { ConsoleLogger } from "@odg/log";
import { describe, expect, test } from "vitest";

import { ConfigName, ContainerName } from "#enums";
import { HttpServer } from "#http";
import { HealthService } from "#services";

import { container } from "../../setup/container.js";

describe("Container", () => {
    test("binds the kernel primitives", () => {
        expect(container.isBound(ContainerName.Config)).toBe(true);
        expect(container.isBound(ContainerName.Logger)).toBe(true);
        expect(container.getOptional(ContainerName.ConsoleLogger)).toBeInstanceOf(ConsoleLogger);
        expect(container.get(ContainerName.Container)).toBe(container);
        expect(container.getOptional("unknown" as keyof ContainerInterface)).toBeUndefined();
    });

    test("binds the app infra that depends on Config", () => {
        expect(container.isBound(ContainerName.Database)).toBe(true);
    });

    test("builds the pool from Config and hands it to Drizzle", async () => {
        const config = container.get(ContainerName.Config);
        const pool = container.get(ContainerName.DatabasePool);

        expect(container.get(ContainerName.Database).$client).toBe(pool);
        expect(pool.options).toMatchObject({
            max: await config.get(ConfigName.DB_MAX_CONNECTIONS),
            connectionTimeoutMillis: await config.get(ConfigName.DB_CONNECT_TIMEOUT),
            statement_timeout: await config.get(ConfigName.DB_STATEMENT_TIMEOUT),
            application_name: await config.get(ConfigName.APP_NAME),
        });
    });

    test("auto-registers decorated classes", () => {
        expect(container.get(ContainerName.HealthService)).toBeInstanceOf(HealthService);
        expect(container.get(ContainerName.HttpServer)).toBeInstanceOf(HttpServer);
    });

    test("binds the JSON logger plugin", () => {
        expect(container.isBound(ContainerName.JSONLoggerPlugin)).toBe(true);
    });
});
