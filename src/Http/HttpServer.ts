import type { ContainerInterface } from "#types";
import { detach, ODGDecorators, timeout } from "@odg/chemical-x";
import {
    CorsMiddleware,
    ErrorBoundaryMiddleware,
    ExceptionSerializer,
    HttpPipeline,
    type HttpRequestInterface,
    OpenApiDocumentMiddleware,
    OpenApiMiddleware,
    RpcMiddleware,
} from "@odg/http";
import type { Logger } from "@odg/log";
import type { Server } from "bun";

import type { Container } from "#app/Container.js";
import { $inject } from "#app/ContainerInject.js";
import { RequestContainer } from "#app/RequestContainer.js";
import { ConfigName, ContainerName } from "#enums";

import type { HttpContext } from "./context.js";
import { AccessLogMiddleware } from "./Middlewares/AccessLogMiddleware.js";
import { healthLivePath, healthPath } from "./paths.js";
import * as Routes from "./Routes/index.js";

@ODGDecorators.injectable(ContainerName.HttpServer, "Singleton")
export class HttpServer {

    private server: Server<unknown> | null = null;

    public constructor(
        @$inject(ContainerName.Config) private readonly config: ContainerInterface[ContainerName.Config],
        @$inject(ContainerName.Container) private readonly container: Container,
        @$inject(ContainerName.Logger) private readonly logger: Logger,
    ) {
    }

    /**
     * Builds the pipeline this API serves. Exposed so tests can drive the whole request path with
     * a `Request` and no socket — it is not a parallel path, it is the very object `listen` hands
     * to the runtime.
     *
     * @returns {Promise<HttpPipeline>} A configured, not-yet-listening pipeline
     */
    public async create(): Promise<HttpPipeline> {
        const [ appName, environment, webUrl ] = await Promise.all([
            this.config.get(ConfigName.APP_NAME),
            this.config.get(ConfigName.APP_ENV),
            this.config.get(ConfigName.WEB_URL),
        ]);

        const apiPrefix = "/api";

        // Probes only speak REST.
        const probePaths = [ healthPath, healthLivePath ].map((path) => `${apiPrefix}${path}`);

        const serializer = new ExceptionSerializer(environment !== "production");

        // Called once per request, by whichever transport claimed it: the one place that builds its Container.
        const context = (incoming: HttpRequestInterface): HttpContext => ({
            container: new RequestContainer(this.container, incoming.request, incoming.requestId),
            requestId: incoming.requestId,
        });

        return new HttpPipeline({
            logger: this.logger,
            middlewares: [
                new AccessLogMiddleware(this.logger, probePaths),
                new ErrorBoundaryMiddleware({ logger: this.logger, serializer }),
                new CorsMiddleware({ origins: [ webUrl ] }),
                new OpenApiDocumentMiddleware(Routes, { path: `${apiPrefix}/openapi`, title: appName }),
                new RpcMiddleware(Routes, { context, prefix: "/rpc" }),
                new OpenApiMiddleware(Routes, { context, prefix: apiPrefix, serializer }),
            ],
        });
    }

    /**
     * Builds the pipeline and starts listening.
     *
     * @returns {Promise<void>}
     */
    /* istanbul ignore next -- Bun runtime boundary: the suite runs on Node, where `Bun.serve` does
       not exist. Everything with a decision in it lives in `create()`, which the suite drives
       directly; this method only hands that pipeline to the runtime. */
    public async listen(): Promise<void> {
        const pipeline = await this.create();
        const port = await this.config.get(ConfigName.HTTP_PORT);
        const idleTimeoutMs = await this.config.get(ConfigName.HTTP_IDLE_TIMEOUT);

        /*
         * 1 MiB. `Bun.serve` would otherwise accept up to 128 MB, which is a cheap way for one
         * client to pin the process's memory.
         */
        const maxRequestBodySize = 1_048_576;
        const hostname = "0.0.0.0";
        const millisecondsPerSecond = 1000;

        this.server = Bun.serve({
            fetch: async (request: Request): Promise<Response> => pipeline.fetch(request),
            hostname,
            idleTimeout: Math.ceil(idleTimeoutMs / millisecondsPerSecond),
            maxRequestBodySize,
            port,
        });

        await this.logger.info(`Http server listening on http://${hostname}:${port}`);
    }

    /**
     * Stops the server: refuses new connections and waits for the in-flight requests to finish.
     * Not `stop(true)` up front, which aborts them — on SIGTERM that would drop every request the
     * orchestrator was still draining. A drain that fails or outlives `HTTP_SHUTDOWN_TIMEOUT` is
     * logged and then aborted.
     *
     * @returns {Promise<void>}
     */
    public async close(): Promise<void> {
        const { server } = this;

        this.server = null;

        if (!server) {
            return;
        }

        const isStopped = await detach(timeout({
            name: "HttpServer.close",
            timeout: await this.config.get(ConfigName.HTTP_SHUTDOWN_TIMEOUT),
            callback: async () => server.stop().then(() => true),
        }), this.logger);

        if (!isStopped) {
            await server.stop(true);
        }
    }

}
