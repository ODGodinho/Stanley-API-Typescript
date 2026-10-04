import { JSONLoggerPlugin, type LoggerObjectInterface } from "@odg/json-log";
import { Logger, type LoggerInterface } from "@odg/log";
import {
    describe,
    expect,
    test,
    vi,
} from "vitest";

import { AccessLogMiddleware } from "#http/Middlewares/AccessLogMiddleware.js";

describe("AccessLogMiddleware", () => {
    /** The same pipeline `Kernel.bootLogs` builds, with a spy where the ConsoleLogger would be. */
    test("writes one structured line with identifier, response status and timestamps", async () => {
        const logger = new Logger();
        const plugin = new JSONLoggerPlugin("stanley-api");
        const { promise, resolve } = Promise.withResolvers<unknown>();
        const handler = {
            log: vi.fn(async (_level: unknown, message: unknown) => {
                resolve(message);
            }),
        };

        plugin.setIdentifier("request-1");
        logger.pushProcessor(plugin);
        logger.pushHandler(handler as unknown as LoggerInterface);

        const middleware = new AccessLogMiddleware(logger);
        const request = new Request("http://localhost/api/users");

        await middleware.handle({ request, requestId: "request-1" }, async () => new Response(null, {
            headers: { "content-type": "application/json" },
            status: 201,
        }));

        const line = await promise as LoggerObjectInterface;

        expect(handler.log).toHaveBeenCalledTimes(1);
        expect(line.identifier).toBe("request-1");
        expect(line.request).toMatchObject({
            method: "GET",
            response: { headers: { "content-type": "application/json" }, status: 201 },
            url: "http://localhost/api/users",
        });
        expect(line.request?.timestamps).toBeGreaterThanOrEqual(0);
    });
});
