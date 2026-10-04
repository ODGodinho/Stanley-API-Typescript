import * as zod from "zod";

/**
 * Class with custom validators
 *
 * @class CustomValidator
 */
export class CustomValidator {

    public static zodStringToBoolean(): zod.ZodType<boolean> {
        return zod.union([
            zod.boolean(),
            zod.string().trim().pipe(
                zod.enum([ "true", "false" ]).transform((value): boolean => value === "true"),
            ),
        ]);
    }

    /**
     * A TCP port. Both `HTTP_PORT` and `DB_PORT` are the same kind of value, so the bounds are the
     * validator's own rather than two numbers the config schema has to carry and pass in.
     *
     * @returns {zod.z.ZodCoercedNumber} Schema accepting an in-range port, from a string or number
     */
    public static zodTcpPort(): zod.z.ZodCoercedNumber {
        const minimumTcpPort = 1;
        const maximumTcpPort = 65_535;

        return this.zodNumberMinMax(minimumTcpPort, maximumTcpPort);
    }

    public static zodNumberMinMax(minimum: number, maximum: number): zod.z.ZodCoercedNumber {
        return zod.coerce.number().int().min(minimum).max(maximum);
    }

}
