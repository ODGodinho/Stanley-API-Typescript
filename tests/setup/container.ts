import { Container } from "#app/Container.js";
import { RequestContainer } from "#app/RequestContainer.js";

const container = new Container();

/**
 * The Container the pipeline builds for one request, without a pipeline.
 *
 * @param {string} requestId Correlation id this request is served under
 * @param {Request} request The incoming request
 * @returns {RequestContainer} A container scoped to that one request
 */
function forRequest(requestId = "request-1", request = new Request("http://localhost/api/health")): RequestContainer {
    return new RequestContainer(container, request, requestId);
}

export {
    container,
    forRequest,
};
