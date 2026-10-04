import {
    describe,
    expect,
    test,
    vi,
} from "vitest";

import { ContainerName } from "#enums";

import { container } from "../../setup/container.js";

describe("HealthService", () => {
    test("reports ok with uptime and timestamp when the database answers", async () => {
        vi.spyOn(container.get(ContainerName.Database), "execute").mockResolvedValue(undefined as never);

        const result = await container.get(ContainerName.HealthService).check();

        expect(result.status).toBe("ok");
        expect(result.database).toBe("up");
        expect(result.uptimeSeconds).toBeGreaterThan(0);
        expect(new Date(result.timestamp).toISOString()).toBe(result.timestamp);
    });

    /**
     * The case the route exists for: the process is alive, the database is not. Reporting `ok`
     * here is what makes an orchestrator keep sending traffic to an instance that fails every
     * query.
     */
    test("reports degraded when the database probe fails", async () => {
        vi.spyOn(container.get(ContainerName.Database), "execute")
            .mockRejectedValue(new Error("ECONNREFUSED"));

        const result = await container.get(ContainerName.HealthService).check();

        expect(result.status).toBe("degraded");
        expect(result.database).toBe("down");
    });

    test("reports the database down when the probe outlives its timeout", async () => {
        vi.spyOn(container.get(ContainerName.Database), "execute")
            .mockReturnValue(new Promise(() => {
                // Never settles: a probe that hangs
            }) as never);

        const result = await container.get(ContainerName.HealthService).check();

        expect(result.status).toBe("degraded");
        expect(result.database).toBe("down");
    });

    test("answers liveness without touching the database", () => {
        const execute = vi.spyOn(container.get(ContainerName.Database), "execute");

        execute.mockClear();

        expect(container.get(ContainerName.HealthService).live().status).toBe("ok");
        expect(execute).not.toHaveBeenCalled();
    });
});
