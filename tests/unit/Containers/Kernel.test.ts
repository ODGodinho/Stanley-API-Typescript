import {
    beforeEach,
    describe,
    expect,
    test,
    vi,
} from "vitest";

import { Container } from "#app/Container.js";
import { ContainerName } from "#enums";

describe("Kernel", () => {
    let container: Container;

    beforeEach(async () => {
        container = new Container();
        await container.setUp();

        vi.spyOn(container.get(ContainerName.Logger), "info").mockImplementation(async (): Promise<void> => {
            // Silence boot logs
        });
        vi.spyOn(container.get(ContainerName.HttpServer), "listen").mockResolvedValue();
        vi.spyOn(container.get(ContainerName.HttpServer), "close").mockResolvedValue();
    });

    test("boots and shuts down", async () => {
        const kernel = container.get(ContainerName.Kernel);

        await kernel.boot();
        expect(container.get(ContainerName.HttpServer).listen).toHaveBeenCalled();
        await kernel.shutdown();
        expect(container.get(ContainerName.HttpServer).close).toHaveBeenCalled();
    });

    test("logs idle pool errors instead of crashing the process", async () => {
        const kernel = container.get(ContainerName.Kernel);
        const error = vi.spyOn(container.get(ContainerName.Logger), "error").mockResolvedValue();
        const failure = new Error("terminating connection due to administrator command");

        await kernel.boot();

        expect(() => container.get(ContainerName.DatabasePool).emit("error", failure)).not.toThrow();
        expect(error).toHaveBeenCalledWith(failure);

        await kernel.shutdown();
    });

    test("closes the server, ends the pool, then logs — in that order", async () => {
        const calls: string[] = [];

        function record(name: string): () => Promise<void> {
            return async (): Promise<void> => {
                calls.push(name);
            };
        }

        vi.spyOn(container.get(ContainerName.HttpServer), "close").mockImplementation(record("close"));
        vi.spyOn(container.get(ContainerName.DatabasePool), "end").mockImplementation(record("end"));
        vi.spyOn(container.get(ContainerName.Logger), "info").mockImplementation(record("info"));

        await container.get(ContainerName.Kernel).shutdown();

        expect(calls).toEqual([ "close", "end", "info" ]);
    });

    test("signals readiness to the process manager when available", async () => {
        const send = vi.fn((): boolean => true);
        const originalSend = process.send;

        process.send = send;

        const kernel = container.get(ContainerName.Kernel);

        try {
            await kernel.boot();

            expect(send).toHaveBeenCalledWith("ready");
        } finally {
            await kernel.shutdown();
            process.send = originalSend;
        }
    });
});
