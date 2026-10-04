import "reflect-metadata";

import { Container } from "#app/Container.js";
import { ContainerName } from "#enums";

const container = new Container();

try {
    await container.setUp();
    await container.get(ContainerName.Kernel).boot();
} catch (exception) {
    const logger = container.getOptional(ContainerName.Logger);

    if (logger && logger.getHandlers().length > 0) {
        await logger.emergency(exception);
    } else {
        // eslint-disable-next-line no-console -- last-resort output: no logger, or one with no handler yet
        console.error(exception);
    }

    process.exit(1);
}
