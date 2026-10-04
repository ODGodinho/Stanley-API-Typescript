import type * as zod from "zod";

import type { HealthValidator } from "#validators";

export namespace HealthInterface {
    export type OutputStatus = zod.infer<typeof HealthValidator.outputValidator>;

    export type LiveStatus = zod.infer<typeof HealthValidator.liveOutputValidator>;
}
