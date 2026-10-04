import { detach } from "@odg/chemical-x";
import type { HttpDispatchType, HttpRequestInterface, MiddlewareInterface } from "@odg/http";
import type { Logger } from "@odg/log";
import { MessageResponse } from "@odg/message";

/**
 * One line per response, for the structured log pipeline.
 *
 * It lives here rather than in `@odg/http` because it answers a question only this API can: not
 * "how does a request become a response", but "what is worth keeping about it afterwards" — which
 * routes are noise, what the line should say, which index it lands in.
 *
 * It belongs **above** the error boundary in the array. From there its `await next(...)` returns
 * every response the API produces, the serialized exceptions and the 404 included; below the
 * boundary it would see only the requests that succeeded.
 */
export class AccessLogMiddleware implements MiddlewareInterface {

    /**
     * Probe routes. A compose healthcheck runs every 30s and a Kubernetes probe far more often, so
     * logging their successes buries the real traffic. A failing probe is still logged — that is
     * the line anyone actually needs.
     */
    private readonly quietPaths: Set<string>;

    public constructor(
        private readonly logger: Logger,
        quietPaths: string[] = [],
    ) {
        this.quietPaths = new Set(quietPaths);
    }

    /**
     * Records the response the rest of the pipeline produced.
     *
     * @param {HttpRequestInterface} context The request and its correlation id
     * @param {HttpDispatchType} next The rest of the pipeline
     * @returns {Promise<Response>} The response, untouched
     */
    public async handle(context: HttpRequestInterface, next: HttpDispatchType): Promise<Response> {
        const startTime = Date.now();
        const response = await next(context);
        const endTime = Date.now();
        const { request, requestId } = context;
        const { pathname } = new URL(request.url);

        if (!this.quietPaths.has(pathname)) {
            /*
             * Detached: the write must not hold the response open, and a log transport that is down
             * must not turn an answered request into a failed one.
             */
            const line = new MessageResponse(
                {
                    endTime,
                    method: request.method,
                    startTime,
                    timestamps: endTime - startTime,
                    url: request.url,
                },
                { data: undefined, headers: response.headers.toJSON(), status: response.status },
            );

            void detach(this.logger.info(line, { requestId }), this.logger);
        }

        return response;
    }

}
