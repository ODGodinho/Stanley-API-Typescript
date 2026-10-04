import {
    describe,
    expect,
    test,
    vi,
} from "vitest";

import { ContainerName } from "#enums";

import { container } from "../../setup/container.js";

type Stop = (force?: boolean) => Promise<void>;

/**
 * Plants a fake `Bun.Server` — `Bun.serve` does not exist on the Node runner.
 *
 * @param {Stop} stop Double for `server.stop`
 * @returns {Promise<void>} Resolves once `close()` has run
 */
async function closeListening(stop: Stop): Promise<void> {
    const http = container.get(ContainerName.HttpServer);

    Object.assign(http, { server: { stop } });

    await http.close();
}

describe("HttpServer.close", () => {
    test("is a no-op when it never listened", async () => {
        const http = container.get(ContainerName.HttpServer);

        await http.close();

        expect(Reflect.get(http, "server")).toBeNull();
    });

    test("drains without aborting when stop() resolves", async () => {
        const stop = vi.fn<Stop>().mockResolvedValue(undefined);

        await closeListening(stop);

        expect(stop).toHaveBeenCalledTimes(1);
        expect(stop).toHaveBeenCalledWith();
    });

    test("aborts with stop(true) when the drain fails", async () => {
        const stop = vi.fn<Stop>()
            .mockRejectedValueOnce(new Error("drain failed"))
            .mockResolvedValue(undefined);

        await closeListening(stop);

        expect(stop).toHaveBeenLastCalledWith(true);
    });
});
