import { detach, ODGDecorators } from "@odg/chemical-x";

import type { Container } from "#app/Container.js";
import { $inject } from "#app/ContainerInject.js";
import { ContainerName } from "#enums";

/**
 * Owns every process-level event: uncaught failures and the termination signals that start a
 * graceful shutdown. The Kernel is resolved lazily from the Container instead of injected,
 * because the Kernel already depends on this class.
 */
@ODGDecorators.injectable(ContainerName.ProcessKernel, "Singleton")
export class ProcessKernel {

    private isTerminating = false;

    public constructor(
        @$inject(ContainerName.Container) public readonly container: Container,
    ) {
    }

    public async register(): Promise<void> {
        const shutdownSignals = [ "SIGINT", "SIGTERM" ] as const;

        process.on("uncaughtException", (error: unknown): void => {
            void this.uncaughtException(error);
        });

        process.on("unhandledRejection", (error: unknown): void => {
            void this.unhandledRejection(error);
        });

        for (const signal of shutdownSignals) {
            process.on(signal, (): void => {
                void this.terminate();
            });
        }
    }

    private async uncaughtException(error: unknown): Promise<void> {
        const logger = this.container.getOptional(ContainerName.Logger);

        await detach(logger?.emergency(error), logger ?? null);
    }

    private async unhandledRejection(error: unknown): Promise<void> {
        const logger = this.container.getOptional(ContainerName.Logger);

        await detach(logger?.error(error), logger ?? null);
    }

    private async terminate(code = 0): Promise<void> {
        if (this.isTerminating) {
            return;
        }

        const logger = this.container.getOptional(ContainerName.Logger);

        this.isTerminating = true;

        let exitCode = code;

        try {
            await this.container.get(ContainerName.Kernel).shutdown();
        } catch (exception) {
            exitCode = 1;

            await detach(logger?.emergency(exception), logger ?? null);
        } finally {
            process.exit(exitCode);
        }
    }

}
