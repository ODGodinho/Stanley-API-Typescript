/* eslint-disable max-classes-per-file -- one fixture per scope the warm-up has to tell apart */
import { injectable, type Newable } from "inversify";
import { describe, expect, test } from "vitest";

import { Container } from "#app/Container.js";
import { $inject } from "#app/ContainerInject.js";
import { RequestContainer } from "#app/RequestContainer.js";
import { ContainerName } from "#enums";

import { forRequest } from "../../setup/container.js";

const hint = "check the enum entry, @types/ContainerInterface.d.ts, the barrel importing the class, and its decorator";

/*
 * Plain inversify `injectable` instead of `ODGDecorators.injectable`, which would register the
 * fixtures in every Container any other suite boots.
 */
@injectable("Singleton")
class CapturingSingleton {

    public constructor(@$inject(ContainerName.RequestId) public readonly requestId: string) {
    }

}

@injectable()
class RequestAware {

    public constructor(@$inject(ContainerName.RequestId) public readonly requestId: string) {
    }

}

/**
 * Boots a Container whose `HealthService` is replaced by `target`, the way a class of the app
 * with that scope would be bound.
 *
 * @param {Newable} target The fixture
 * @returns {Promise<Container>} The booted Container, not warmed again yet
 */
async function bootWith(target: Newable): Promise<Container> {
    const booting = new Container();

    await booting.setUp();
    booting.unbind(ContainerName.HealthService);
    booting.bind(ContainerName.HealthService).to(target as never);

    return booting;
}

/*
 * A binding that is missing is not a type error: a class left out of its barrel is never
 * evaluated and its decorator never runs.
 */
describe("Container wiring", () => {
    test.each(Object.values(ContainerName))("resolves %s inside a request", (name) => {
        expect(() => forRequest().get(name), `"${name}" did not resolve — ${hint}`).not.toThrow();
    });

    // A child binding without `inSingletonScope()` would hand two classes of one request two objects.
    test.each(Object.values(ContainerName).filter((name) => forRequest().isCurrentBound(name)))(
        "%s, bound by RequestContainer, is one per request",
        (name) => {
            const [ first, second ] = [ forRequest("request-1"), forRequest("request-2") ];

            expect(first.get(name)).toBe(first.get(name));
            expect(first.get(name)).not.toBe(second.get(name));
        },
    );
});

describe("Container.warm", () => {
    test("fails the boot when a Singleton depends on the request", async () => {
        const booting = await bootWith(CapturingSingleton);
        const error = await booting.warm().catch((exception: unknown) => exception);

        expect(error).toBeInstanceOf(Error);
        expect((error as Error).message).toContain(`"${ContainerName.HealthService}" is "Singleton" but depends on the request`);
    });

    test("accepts a class without scope that depends on the request", async () => {
        const booting = await bootWith(RequestAware);

        await booting.warm();

        const request = new RequestContainer(booting, new Request("https://localhost/"), "request-1");

        expect((request.get(ContainerName.HealthService) as unknown as RequestAware).requestId).toBe("request-1");
    });
});
