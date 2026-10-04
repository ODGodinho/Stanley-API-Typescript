import { ContainerName } from "#enums";
import { ServiceUnavailableException } from "#exceptions";
import { HealthValidator } from "#validators";

import { base } from "../context.js";
import { healthLivePath, healthPath } from "../paths.js";

export const show = base
    .route({ method: "GET", path: healthPath })
    .output(HealthValidator.outputValidator)
    .handler(async ({ context }) => {
        const status = await context.container.get(ContainerName.HealthService).check();

        if (status.status === "degraded") {
            throw new ServiceUnavailableException("Database is unreachable");
        }

        return status;
    });

/**
 * Liveness: no I/O, so a database outage cannot make the orchestrator restart every pod. `show` is
 * the readiness probe.
 */
export const live = base
    .route({ method: "GET", path: healthLivePath })
    .output(HealthValidator.liveOutputValidator)
    .handler(({ context }) => context.container.get(ContainerName.HealthService).live());
