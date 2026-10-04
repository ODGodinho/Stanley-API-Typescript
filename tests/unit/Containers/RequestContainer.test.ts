import { describe, expect, test } from "vitest";

import { ContainerName } from "#enums";

import { container, forRequest } from "../../setup/container.js";

/*
 * What a request's Container has to be true for: its objects never reach the process nor another
 * request, the process's are not rebuilt per request, and its own are one per request.
 */
describe("RequestContainer", () => {
    test("binds the request objects in the child only", () => {
        const request = forRequest("request-1");

        expect(request.isCurrentBound(ContainerName.Request)).toBe(true);
        expect(request.get(ContainerName.RequestId)).toBe("request-1");

        // The root is typed without the request names: asking it for one is the mistake being tested.
        expect(container.isBound(ContainerName.RequestId as never)).toBe(false);
    });

    test("resolves the process's Singletons through the child, and shares them between requests", () => {
        const [ first, second ] = [ forRequest("request-1"), forRequest("request-2") ];

        expect(first.get(ContainerName.HealthService)).toBe(container.get(ContainerName.HealthService));
        expect(first.get(ContainerName.Database)).toBe(second.get(ContainerName.Database));
        expect(first.get(ContainerName.Logger)).toBe(container.get(ContainerName.Logger));
    });
});
