import { Exception } from "@odg/exception";
import { HttpPipeline } from "@odg/http";
import {
    beforeEach,
    describe,
    expect,
    test,
    vi,
} from "vitest";

import { ContainerName } from "#enums";

import { container } from "../../setup/container.js";

const healthPath = "/api/health";
const livePath = "/api/health/live";
const origin = "http://localhost:5173";

const served: { pipeline?: HttpPipeline } = {};

/**
 * Drives the pipeline the way `Bun.serve` would, minus the socket. Not a parallel code path — it
 * is the exact object `listen()` hands to the runtime.
 *
 * @param {string} path Request path
 * @param {RequestInit} init Method, headers and body
 * @returns {Promise<Response>} The response
 */
async function call(path: string, init: RequestInit = {}): Promise<Response> {
    served.pipeline ??= await container.get(ContainerName.HttpServer).create();

    return served.pipeline.fetch(new Request(new URL(path, "http://localhost"), init));
}

/*
 * How a request becomes a response belongs to `@odg/http` and is tested there. What this suite
 * proves is this API's wiring: that the Container handed the package the right procedures,
 * handlers, origins and Service resolver.
 */
describe("HTTP wiring", () => {
    /*
     * `/api/health` round-trips to the database. Stubbing the probe keeps these cases about the
     * wiring instead of about Postgres being up.
     */
    beforeEach(() => {
        vi.spyOn(container.get(ContainerName.Database), "execute").mockResolvedValue(undefined as never);
    });

    test("resolves a Service through the context and returns its payload unwrapped", async () => {
        const response = await call(healthPath);

        expect(response.status).toBe(200);

        const body = await response.json() as Record<string, unknown>;

        expect(body.status).toBe("ok");
        expect(body).not.toHaveProperty("success");
        expect(body).not.toHaveProperty("data");
    });

    /**
     * The whole reason the probe exists: a process whose database is unreachable must answer with
     * a failing status, or the compose healthcheck and any orchestrator probe keep it in rotation.
     */
    test("answers 503 on the probe when the database is unreachable", async () => {
        vi.spyOn(container.get(ContainerName.Database), "execute")
            .mockRejectedValue(new Error("ECONNREFUSED"));

        const response = await call(healthPath);

        expect(response.status).toBe(503);
        expect((await response.json() as { type: string }).type).toBe("SERVICE_UNAVAILABLE");
    });

    test("mounts the same procedures on the native surface for @orpc/client", async () => {
        const response = await call("/rpc/health/show");

        expect(response.status).toBe(200);
        expect((await response.json() as { json: { status: string } }).json.status).toBe("ok");
    });

    test("serves an OpenAPI document covering every procedure", async () => {
        const response = await call("/api/openapi");

        expect(response.status).toBe(200);

        const body = await response.json() as { openapi: string; paths: Record<string, unknown> };

        expect(body.openapi).toBeTypeOf("string");
        expect(body.paths["/health"]).toBeDefined();
    });

    test("correlates every response with an x-request-id header", async () => {
        const response = await call(healthPath);

        expect(response.headers.get(HttpPipeline.requestIdHeader)).toBeTypeOf("string");
    });

    test("allows the configured web origin and withholds any other", async () => {
        const allowed = await call(healthPath, { headers: { origin } });
        const rejected = await call(healthPath, { headers: { origin: "https://evil.example" } });

        expect(allowed.headers.get("access-control-allow-origin")).toBe(origin);
        expect(allowed.headers.get("access-control-allow-credentials")).toBe("true");
        expect(rejected.headers.has("access-control-allow-origin")).toBe(false);
    });

    test("maps an unmatched path to the structured 404", async () => {
        const response = await call("/nothing-here");

        expect(response.status).toBe(404);
        expect((await response.json() as { type: string }).type).toBe("NotFoundException");
    });

    /** A compose healthcheck every 30s would otherwise bury the real traffic. */
    test("keeps successful probes out of the access log", async () => {
        const info = vi.spyOn(container.get(ContainerName.Logger), "info").mockResolvedValue();

        await call(healthPath);

        expect(info).not.toHaveBeenCalled();
    });

    /**
     * `close()` is the Kernel's half of the lifecycle, and this suite never binds a port — so the
     * optional chain is the path that also runs in production, on a process that dies before
     * `listen()`. It must be a no-op, not a crash.
     */
    test("closes without a running server", async () => {
        await container.get(ContainerName.HttpServer).close();
    });

    /** The orchestrator must not restart every pod because the database went away. */
    test("answers liveness with 200 while the database is unreachable", async () => {
        vi.spyOn(container.get(ContainerName.Database), "execute")
            .mockRejectedValue(new Error("ECONNREFUSED"));

        const response = await call(livePath);

        expect(response.status).toBe(200);
        expect((await response.json() as { status: string }).status).toBe("ok");
    });

    test("answers readiness with 503 when the database probe hangs", async () => {
        vi.spyOn(container.get(ContainerName.Database), "execute")
            .mockReturnValue(new Promise(() => {
                // Never settles: a probe that hangs
            }) as never);

        const response = await call(healthPath);

        expect(response.status).toBe(503);
    });

    test("keeps successful liveness probes out of the access log", async () => {
        const info = vi.spyOn(container.get(ContainerName.Logger), "info").mockResolvedValue();

        info.mockClear();
        await call(livePath);

        expect(info).not.toHaveBeenCalled();
    });

    // A drain that fails or never ends must not hold SIGTERM hostage: log it, then abort.
    test.each([ "hangs", "fails" ])("aborts the in-flight requests when the drain %s", async (drain) => {
        const httpServer = container.get(ContainerName.HttpServer);
        const error = vi.spyOn(container.get(ContainerName.Logger), "error").mockResolvedValue();
        const stop = vi.fn(async (isForced?: boolean) => {
            if (isForced) {
                return;
            }

            if (drain === "fails") {
                throw new Exception("stop failed");
            }

            await new Promise(() => {
                // A drain that never finishes
            });
        });

        vi.spyOn(container.get(ContainerName.Config), "get").mockResolvedValueOnce(1);
        error.mockClear();
        Object.assign(httpServer, { server: { stop } });

        await httpServer.close();

        expect(stop).toHaveBeenNthCalledWith(1);
        expect(stop).toHaveBeenNthCalledWith(2, true);
        expect(error).toHaveBeenCalledTimes(1);
    });
});
