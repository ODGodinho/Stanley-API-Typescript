import { Exception } from "@odg/exception";
import {
    afterEach,
    beforeEach,
    describe,
    expect,
    type Mock,
    test,
    vi,
} from "vitest";

import { Container } from "#app/Container.js";
import { ContainerName } from "#enums";
import type { ProcessKernel } from "#kernel";

/**
 * The handlers fire their work with `void`, so the test cannot await it. Everything behind
 * them is promise-only (`detach` has no timers), and `setImmediate` runs after the microtask
 * queue drains — `vi.waitFor` would do the same, but `bun test` does not implement it.
 */
async function flush(): Promise<void> {
    await new Promise<void>((resolve) => {
        setImmediate(resolve);
    });
}

describe("ProcessKernel", () => {
    let capturedUncaughtException: ((...parameters: unknown[]) => void) | undefined;
    let capturedUnhandledRejection: ((...parameters: unknown[]) => void) | undefined;
    let capturedTerminate: ((...parameters: unknown[]) => void) | undefined;
    let container: Container;
    let processKernel: ProcessKernel;
    let exit: Mock<typeof process.exit>;

    function mockProcessOn(event: string | symbol, listener: (...parameters: unknown[]) => void): typeof process {
        switch (event) {
            case "uncaughtException": {
                capturedUncaughtException = listener;

                break;
            }

            case "unhandledRejection": {
                capturedUnhandledRejection = listener;

                break;
            }

            case "SIGINT": {
                capturedTerminate = listener;

                break;
            }

            default: {
                break;
            }
        }

        return process;
    }

    /*
     * One Container per case: `terminate` latches on `isTerminating`, so a shared instance would
     * make every test after the first shutdown silently take the early return. `process.on` is
     * mocked before `setUp` because `setUp` registers the handlers itself, through `Kernel.init`.
     */
    beforeEach(async () => {
        vi.restoreAllMocks();

        capturedUncaughtException = undefined;
        capturedUnhandledRejection = undefined;
        capturedTerminate = undefined;

        vi.spyOn(process, "on").mockImplementation(mockProcessOn as typeof process.on);
        exit = vi.spyOn(process, "exit").mockReturnValue(undefined as never);

        container = new Container();
        await container.setUp();

        processKernel = container.get(ContainerName.ProcessKernel);
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    test("registers uncaught failures and shutdown signals", () => {
        expect(capturedUncaughtException).toBeDefined();
        expect(capturedUnhandledRejection).toBeDefined();
        expect(capturedTerminate).toBeDefined();
    });

    test("logs an uncaught exception through the logger", async () => {
        const emergency = vi.spyOn(container.get(ContainerName.Logger), "emergency").mockResolvedValue();

        capturedUncaughtException?.(new Exception("Test error"));
        await flush();

        expect(emergency).toHaveBeenCalledWith(expect.any(Exception));
    });

    /**
     * Logging is all an uncaught exception triggers: the process keeps serving, and draining is
     * left to the termination signals.
     */
    test("keeps the process up after an uncaught exception", async () => {
        const shutdown = vi.spyOn(container.get(ContainerName.Kernel), "shutdown").mockResolvedValue();

        vi.spyOn(container.get(ContainerName.Logger), "emergency").mockResolvedValue();

        capturedUncaughtException?.(new Exception("Boom"));
        await flush();

        expect(shutdown).not.toHaveBeenCalled();
        expect(exit).not.toHaveBeenCalled();
    });

    /**
     * The logger is the one collaborator these handlers cannot assume is working: a log that
     * rejects falls through `detach` to `console.error` instead of escaping the handler.
     */
    test("falls back to console.error when logging the uncaught exception fails", async () => {
        const consoleError = vi.spyOn(console, "error").mockImplementation((): void => {
            // The last-resort fallback writes here; silence it so the suite output stays readable.
        });

        vi.spyOn(container.get(ContainerName.Logger), "emergency")
            .mockRejectedValue(new Exception("Logger error"));
        vi.spyOn(container.get(ContainerName.Logger), "error")
            .mockRejectedValue(new Exception("Logger error"));

        expect(() => {
            capturedUncaughtException?.(new Exception("Boom"));
        }).not.toThrow();
        await flush();

        expect(consoleError).toHaveBeenCalledTimes(1);
    });

    /**
     * A rejected promise nobody awaited is almost always a side task — a log line that did not
     * ship. Reporting it is right; dropping live traffic over it is not.
     */
    test("reports an unhandled rejection without stopping the process", async () => {
        const error = vi.spyOn(container.get(ContainerName.Logger), "error").mockResolvedValue();
        const shutdown = vi.spyOn(container.get(ContainerName.Kernel), "shutdown").mockResolvedValue();

        capturedUnhandledRejection?.(new Exception("Log transport is down"));
        await flush();

        expect(error).toHaveBeenCalledWith(expect.any(Exception));
        expect(shutdown).not.toHaveBeenCalled();
        expect(exit).not.toHaveBeenCalled();
    });

    test("tolerates an uncaught exception when the logger is not bound", async () => {
        const getOptional = vi.spyOn(processKernel.container, "getOptional").mockReturnValue(undefined);

        expect(() => {
            capturedUncaughtException?.(new Exception("Uncaught exception without logger"));
        }).not.toThrow();
        await flush();

        expect(getOptional).toHaveBeenCalledWith(ContainerName.Logger);
        expect(exit).not.toHaveBeenCalled();
    });

    test("tolerates an unhandled rejection when the logger is not bound", async () => {
        vi.spyOn(processKernel.container, "getOptional").mockReturnValue(undefined);

        expect(() => {
            capturedUnhandledRejection?.(new Exception("Rejection without logger"));
        }).not.toThrow();
        await flush();

        expect(exit).not.toHaveBeenCalled();
    });

    test("exits non-zero when shutdown fails and the logger is not bound", async () => {
        vi.spyOn(container.get(ContainerName.Kernel), "shutdown").mockRejectedValue(new Exception("Shutdown failed"));
        vi.spyOn(processKernel.container, "getOptional").mockReturnValue(undefined);

        capturedTerminate?.();
        await flush();

        expect(exit).toHaveBeenCalledWith(1);
    });

    test("runs shutdown once on repeated signals", async () => {
        const shutdown = vi.spyOn(container.get(ContainerName.Kernel), "shutdown").mockResolvedValue();

        capturedTerminate?.();
        capturedTerminate?.();

        await flush();

        expect(shutdown).toHaveBeenCalledTimes(1);
        expect(exit).toHaveBeenCalledWith(0);
    });

    /**
     * A signal handler receives the signal name as its first argument. Registering `terminate`
     * with `bind` would put `"SIGINT"` where the exit code goes.
     */
    test("ignores the signal name when choosing the exit code", async () => {
        vi.spyOn(container.get(ContainerName.Kernel), "shutdown").mockResolvedValue();

        capturedTerminate?.("SIGINT");

        await flush();

        expect(exit).toHaveBeenCalledWith(0);
    });

    /**
     * The exit code is what an orchestrator reads to tell a clean drain from a failed one, so a
     * shutdown that threw must never report success.
     */
    test("exits non-zero when shutdown fails", async () => {
        vi.spyOn(container.get(ContainerName.Logger), "emergency").mockResolvedValue();
        vi.spyOn(container.get(ContainerName.Kernel), "shutdown")
            .mockRejectedValue(new Exception("Pool did not drain"));

        capturedTerminate?.();

        await flush();

        expect(exit).toHaveBeenCalledWith(1);
    });
});
