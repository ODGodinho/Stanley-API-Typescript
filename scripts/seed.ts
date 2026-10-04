import "reflect-metadata";

import { Container } from "#app/Container.js";
import { ContainerName } from "#enums";

const shouldRollback = process.argv.includes("--down");

const container = new Container();

try {
    await container.setUp();

    const seeder = container.get(ContainerName.DatabaseSeeder);

    await seeder[shouldRollback ? "runDown" : "runUp" as const]();

    // Not `Kernel.shutdown()`: nothing is serving, so there is no drain to wait for.
    await container.get(ContainerName.DatabasePool).end();

    process.exit(0);
} catch (exception) {
    const logger = container.getOptional(ContainerName.ConsoleLogger);

    await logger?.emergency(exception);

    if (!logger) {
        // eslint-disable-next-line no-console -- last-resort output when there is no logger at all
        console.error(exception);
    }

    process.exit(1);
}
