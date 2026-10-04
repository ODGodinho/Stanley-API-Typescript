import type { ConfigInterface } from "@odg/config";
import type { JSONLoggerPlugin } from "@odg/json-log";
import type { Logger, LoggerInterface } from "@odg/log";
import type { Pool } from "pg";

import type { Container } from "#app/Container.js";
import type { ConfigType } from "#configs";
import type { DatabaseSeeder } from "#database";
import type { ContainerName } from "#enums";
import type { HttpServer } from "#http";
import type { Database } from "#interfaces";
import type { Kernel, ProcessKernel } from "#kernel";
import type { HealthService } from "#services";

export interface ContainerInterface {
    /*
     * `Logger`, not `Logger | LoggerInterface`: a union collapses to its narrowest member at every
     * injection site, which would force each consumer of `pushHandler`/`pushProcessor` to
     * re-resolve the binding from the Container. `Logger` already satisfies `LoggerInterface`.
     */
    [ContainerName.Logger]: Logger;
    [ContainerName.ConsoleLogger]: LoggerInterface;
    [ContainerName.JSONLoggerPlugin]: JSONLoggerPlugin;
    [ContainerName.ProcessKernel]: ProcessKernel;
    [ContainerName.Kernel]: Kernel;
    [ContainerName.Container]: Container;
    [ContainerName.Config]: ConfigInterface<ConfigType>;
    [ContainerName.Database]: Database;
    [ContainerName.DatabasePool]: Pool;

    // HTTP
    [ContainerName.HttpServer]: HttpServer;

    // Database
    [ContainerName.DatabaseSeeder]: DatabaseSeeder;

    // Services
    [ContainerName.HealthService]: HealthService;
}

/** What only the `RequestContainer` of one request binds; everything else resolves from the root. */
export interface RequestContainerInterface extends ContainerInterface {
    [ContainerName.Request]: Request;
    [ContainerName.RequestId]: string;
}

/*
 * Anchored on the request map because that is the exhaustive one: the constraint is what makes a
 * missing `ContainerName` entry a `tsc` failure instead of a runtime surprise.
 */
export type ContainerType<T extends Record<ContainerName, unknown> = RequestContainerInterface> = T;

export type ContainerNameType = keyof ContainerType;
