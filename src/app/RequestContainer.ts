import type { RequestContainerInterface } from "#types";
import { Container as ContainerBase } from "@odg/chemical-x";

import { ContainerName } from "#enums";

import type { Container } from "./Container.js";

/**
 * The Container one request lives inside: a child of the process's, holding only what belongs to
 * this request. Everything else resolves from the parent, and nothing bound here reaches the
 * parent or any other request.
 *
 * What is bound here is **one per request**: a constant, or `inSingletonScope()` — which, on a
 * binding of this child, means once per request, not once per process. A `toDynamicValue`
 * without it is Transient and hands every class that injects it a different object.
 *
 * A class that injects anything bound here cannot be `"Singleton"`: it would keep the first
 * request's objects for every request after it. `Container.warm()` refuses that at boot.
 *
 * Built by the ENTRY ring, which is the only code that runs once per unit of work — here a
 * request, in a worker a job. It runs inside the pipeline's synchronous context factory, so it
 * never reads Config: what it needs is read once in `HttpServer.create()` and comes in here.
 */
export class RequestContainer extends ContainerBase<RequestContainerInterface> {

    public constructor(
        parent: Container,
        request: Request,
        requestId: string,
    ) {
        super({ parent });

        this.bind(ContainerName.Request).toConstantValue(request);
        this.bind(ContainerName.RequestId).toConstantValue(requestId);
    }

}
