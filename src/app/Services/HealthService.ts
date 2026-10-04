import { ODGDecorators, timeout } from "@odg/chemical-x";
import { sql } from "drizzle-orm";

import { $inject } from "#app/ContainerInject.js";
import { ContainerName } from "#enums";
import type { Database } from "#interfaces";
import type { HealthInterface } from "#interfaces/HealthInterface.js";

@ODGDecorators.injectable(ContainerName.HealthService, "Singleton")
export class HealthService {

    public constructor(
        @$inject(ContainerName.Database) private readonly database: Database,
    ) {
    }

    /**
     * Readiness: whether the process should receive traffic right now.
     *
     * Degraded when the database is unreachable or does not answer within the probe timeout. The
     * ENTRY ring turns `degraded` into a 503.
     *
     * @returns {Promise<HealthInterface.OutputStatus>} Current status, including the database probe
     */
    public async check(): Promise<HealthInterface.OutputStatus> {
        const isDatabaseReachable = await this.probeDatabase();

        return {
            status: isDatabaseReachable ? "ok" : "degraded",
            database: isDatabaseReachable ? "up" : "down",
            timestamp: new Date().toISOString(),
            uptimeSeconds: process.uptime(),
        };
    }

    /**
     * Liveness: answering at all is the proof. No I/O on purpose.
     *
     * @returns {HealthInterface.LiveStatus} Always ok
     */
    public live(): HealthInterface.LiveStatus {
        return { status: "ok", uptimeSeconds: process.uptime() };
    }

    private async probeDatabase(): Promise<boolean> {
        // A probe that hangs is a probe that times out at the orchestrator instead: answer first.
        const probeTimeout = 1000;

        try {
            await timeout({
                name: "HealthService.probeDatabase",
                timeout: probeTimeout,
                callback: async () => this.database.execute(sql`select 1`),
            });

            return true;
        } catch {
            return false;
        }
    }

}
