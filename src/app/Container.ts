import { AsyncLocalStorage } from "node:async_hooks";

import type { ContainerInterface } from "#types";
import { Container as ContainerBase, ODGDecorators } from "@odg/chemical-x";
import { JsonConfig } from "@odg/config";
import { Exception } from "@odg/exception";
import { JSONLoggerPlugin } from "@odg/json-log";
import { ConsoleLogger, Logger } from "@odg/log";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import { type ConfigType, configValidator } from "#configs";
import * as schema from "#database/schema/index.js";
import { ConfigName, ContainerName } from "#enums";

import { RequestContainer } from "./RequestContainer.js";

import "#database";
import "#http";
import "#kernel";
import "#services";

export class Container extends ContainerBase<ContainerInterface> {

    public async setUp(): Promise<void> {
        await ODGDecorators.loadModule(this);
        await this.bindKernel();
        await this.get(ContainerName.Kernel).init();
        await this.bindApp();
        await this.warm();
    }

    /**
     * Builds every Singleton at boot, from the root, and refuses one that depends on the request.
     *
     * The one scope mistake the compiler cannot see is a `"Singleton"` that injects something only
     * `RequestContainer` binds: built by the first request that resolves it, it would keep that
     * request's objects for every request after it. Two passes, in this order on purpose.
     *
     * First, everything bound here is resolved from the root, before any request exists, so every
     * Singleton that can be built from the process's objects is built from them, once. What fails
     * there needs a request, and is resolved inside two separate requests: only a Singleton answers
     * both with the same object — and that is the mistake.
     *
     * Running the second pass first would cache the Singletons with a request's objects: the very
     * bug it looks for.
     *
     * @throws {Exception} Naming the Singleton that depends on the request
     * @returns {Promise<void>}
     */
    public async warm(): Promise<void> {
        // The request-only names are in the enum too; `isBound` leaves them out, since the root never binds them.
        const names = Object.values(ContainerName) as Array<keyof ContainerInterface>;
        const needsRequest = names.filter((name) => this.isBound(name) && !this.canResolveFromRoot(name));

        if (needsRequest.length === 0) {
            return;
        }

        const [ first, second ] = [ "warm-up-1", "warm-up-2" ].map((requestId) => new RequestContainer(
            this,
            new Request("https://warm-up.invalid/"),
            requestId,
        ));

        for (const name of needsRequest) {
            if (first.get(name) === second.get(name)) {
                throw new Exception(
                    `"${name}" is "Singleton" but depends on the request, so it would keep the first request's `
                    + "objects: drop \"Singleton\" from its decorator, or bind it in RequestContainer",
                );
            }
        }
    }

    /**
     * Bind the minimum required for the Kernel to boot: Config, logger and the container itself.
     *
     * @returns {Promise<void>}
     */
    private async bindKernel(): Promise<void> {
        this.bind(
            ContainerName.Config,
        ).toDynamicValue(() => new JsonConfig<ConfigType>(process.env, configValidator)).inSingletonScope();

        this.bind(ContainerName.Logger).toConstantValue(new Logger({
            scopes: new AsyncLocalStorage(),
        }));
        this.bind(ContainerName.Container).toConstantValue(this);
    }

    /**
     * Bind app infra that depends on Config already being initialized.
     *
     * @returns {Promise<void>}
     */
    private async bindApp(): Promise<void> {
        const config = this.get(ContainerName.Config);

        const [
            appName,
            host,
            port,
            user,
            password,
            databaseName,
            isSslEnable,
            maxConnections,
            connectTimeout,
            statementTimeout,
        ] = await Promise.all([
            config.get(ConfigName.APP_NAME),
            config.get(ConfigName.DB_HOST),
            config.get(ConfigName.DB_PORT),
            config.get(ConfigName.DB_USER),
            config.get(ConfigName.DB_PASSWORD),
            config.get(ConfigName.DB_NAME),
            config.get(ConfigName.DB_SSL_ENABLED),
            config.get(ConfigName.DB_MAX_CONNECTIONS),
            config.get(ConfigName.DB_CONNECT_TIMEOUT),
            config.get(ConfigName.DB_STATEMENT_TIMEOUT),
        ]);

        this.bind(ContainerName.ConsoleLogger).toConstantValue(
            new ConsoleLogger({ shouldShowIdentifier: true }),
        );

        this.bind(
            ContainerName.JSONLoggerPlugin,
        ).toDynamicValue(() => new JSONLoggerPlugin(appName)).inSingletonScope();

        /*
         * Nothing here opens a connection: the Pool connects lazily. Its "error" listener is not
         * wired here either — registering process-level listeners is `Kernel.boot`'s job.
         */
        this.bind(ContainerName.DatabasePool).toDynamicValue(() => new Pool({
            host,
            port,
            user,
            password,
            database: databaseName,
            ssl: isSslEnable,
            max: maxConnections,
            connectionTimeoutMillis: connectTimeout,
            statement_timeout: statementTimeout,
            application_name: appName,
        })).inSingletonScope();

        this.bind(
            ContainerName.Database,
        ).toDynamicValue(() => drizzle(this.get(ContainerName.DatabasePool), { schema })).inSingletonScope();
    }

    /**
     * Whether `name` can be built with the process's objects alone, outside any request.
     *
     * @param {keyof ContainerInterface} name The binding
     * @returns {boolean} False when it needs something only a request has
     */
    private canResolveFromRoot(name: keyof ContainerInterface): boolean {
        try {
            this.get(name);

            return true;
        } catch {
            return false;
        }
    }

}
