import { isProcedure } from "@orpc/server";
import { describe, expect, test } from "vitest";

import * as router from "#http/Routes/index.js";

/**
 * The router is the `Routes/` barrel, so anything a route file exports lands in it. A stray
 * constant would reach oRPC as if it were a procedure — this is the guard that makes the
 * "one route file exports only procedures" rule fail loudly instead of at the first request.
 */
describe("router", () => {
    test("is built from the barrel, one namespace per feature", () => {
        expect(Object.keys(router).toSorted((left, right) => left.localeCompare(right)))
            .toEqual([ "health" ]);
    });

    test("contains nothing but procedures", () => {
        const leaves = Object.entries(router).flatMap(
            ([ feature, procedures ]) => Object.entries(procedures)
                .map(([ name, procedure ]) => [ `${feature}.${name}`, procedure ] as const),
        );

        expect(leaves.length).toBeGreaterThan(0);

        for (const [ name, procedure ] of leaves) {
            expect(isProcedure(procedure), `${name} is not a procedure`).toBe(true);
        }
    });
});
