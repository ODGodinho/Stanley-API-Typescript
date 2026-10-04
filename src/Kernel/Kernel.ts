import { randomUUID } from "node:crypto";

import type { ContainerInterface } from "#types";
import { detach, ODGDecorators } from "@odg/chemical-x";
import type { Logger } from "@odg/log";

import type { Container } from "#app/Container.js";
import { $inject } from "#app/ContainerInject.js";
import { ContainerName } from "#enums";

import type { ProcessKernel } from "./ProcessKernel.js";

@ODGDecorators.injectable(ContainerName.Kernel, "Singleton")
export class Kernel {

    public constructor(
        @$inject(ContainerName.Config) public readonly config: ContainerInterface[ContainerName.Config],
        @$inject(ContainerName.Logger) public readonly logger: Logger,
        @$inject(ContainerName.Container) public readonly container: Container,
        @$inject(ContainerName.ProcessKernel) public readonly processKernel: ProcessKernel,
    ) {
    }

    /**
     * Init before all bindings register — just the essentials the rest of the boot needs.
     *
     * @returns {Promise<void>}
     */
    public async init(): Promise<void> {
        await Promise.all([
            this.processKernel.register(),
            this.config.init(),
        ]);
    }

    /**
     * Boots the app: log pipeline first (so anything that fails later is logged
     * properly), then the ENTRY adapters that wake the process up.
     *
     * @returns {Promise<void>}
     */
    public async boot(): Promise<void> {
        this.bootLogs();
        this.registerEvents();

        await this.logger.info("Kernel starting");
        await this.container.get(ContainerName.HttpServer).listen();

        process.send?.("ready");
    }

    /**
     * Shuts the app down in reverse boot order. Invoked by `ProcessKernel` on
     * SIGINT/SIGTERM — never called directly by the entrypoint.
     *
     * @returns {Promise<void>}
     */
    public async shutdown(): Promise<void> {
        await this.container.getOptional(ContainerName.HttpServer)?.close();
        await this.container.getOptional(ContainerName.DatabasePool)?.end();
        await this.logger.info("Kernel shutdown");
    }

    /**
     * Listeners on the infra `bindApp` created. Idle pool clients emit "error" when the server
     * drops them; unhandled, that kills the process.
     *
     * @returns {void}
     */
    private registerEvents(): void {
        this.container.get(ContainerName.DatabasePool).on("error", (error) => {
            void detach(this.logger.error(error), this.logger);
        });
    }

    private bootLogs(): void {
        this.logger.pushHandler(this.container.get(ContainerName.ConsoleLogger));
        this.logger.pushProcessor(this.container.get(ContainerName.JSONLoggerPlugin));
        this.container.get(ContainerName.JSONLoggerPlugin).setIdentifier(randomUUID());
    }

}
