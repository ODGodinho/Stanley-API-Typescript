import { os } from "@orpc/server";

import type { RequestContainer } from "#app/RequestContainer.js";

/**
 * What every route handler receives. `container` is this request's: what it binds belongs to this
 * request only, and everything else resolves from the process's.
 */
export interface HttpContext {
    container: RequestContainer;
    requestId: string;
}

export const base = os.$context<HttpContext>();
