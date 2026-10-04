import { ODGDecorators } from "@odg/chemical-x";

import type { Container } from "#app/Container.js";
import { $inject } from "#app/ContainerInject.js";
import { ContainerName } from "#enums";

import type { SeederInterface } from "./Seeders/SeederInterface.js";

/**
 * The seeder registry: the single place that declares which seeders exist and in which
 * order they run. `up` runs them in declaration order; `down` reverses it, so a seeder can
 * depend on data created by an earlier one.
 *
 * Registering a new seeder means adding its `ContainerName` to `seeders` below.
 */
@ODGDecorators.injectable(ContainerName.DatabaseSeeder, "Singleton")
export class DatabaseSeeder {

    private readonly seeders = [] as const;

    public constructor(
        @$inject(ContainerName.Container) private readonly container: Container,
    ) {
    }

    public async runUp(): Promise<void> {
        for (const seeder of this.resolve()) {
            await seeder.runUp();
        }
    }

    public async runDown(): Promise<void> {
        for (const seeder of this.resolve().toReversed()) {
            await seeder.runDown();
        }
    }

    private resolve(): SeederInterface[] {
        return this.seeders.map((name) => this.container.get(name));
    }

}
