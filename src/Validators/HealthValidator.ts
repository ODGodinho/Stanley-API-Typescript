import * as zod from "zod";

export namespace HealthValidator {

    export const outputValidator = zod.object({
        status: zod.enum([ "ok", "degraded" ]),
        database: zod.enum([ "up", "down" ]),
        timestamp: zod.string().trim(),
        uptimeSeconds: zod.number(),
    });

    export const liveOutputValidator = zod.object({
        status: zod.literal("ok"),
        uptimeSeconds: zod.number(),
    });
}
