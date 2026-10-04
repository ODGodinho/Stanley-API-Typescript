import { describe, expect, test } from "vitest";

import { CustomValidator } from "#validators";

describe("Custom validator", () => {
    test("coerces true and false strings", () => {
        expect(CustomValidator.zodStringToBoolean().parse("true")).toBe(true);
        expect(CustomValidator.zodStringToBoolean().parse("false")).toBe(false);
        expect(CustomValidator.zodStringToBoolean().parse(true)).toBe(true);
    });

    test("rejects a string that is not true or false", () => {
        expect(() => CustomValidator.zodStringToBoolean().parse("yes")).toThrow();
    });

    test("constrains a number to a range", () => {
        expect(CustomValidator.zodNumberMinMax(1, 10).parse("5")).toBe(5);
        expect(() => CustomValidator.zodNumberMinMax(1, 10).parse("0")).toThrow();
        expect(() => CustomValidator.zodNumberMinMax(1, 10).parse("11")).toThrow();
    });
});
