import { applyTestEnvironment } from "./bootstrap.js";
import { container } from "./container.js";

/*
 * `Headers#toJSON` is a Bun extension the access log relies on. Vitest runs on Node, which lacks
 * it; without this every logged response throws above the error boundary and turns into a 500.
 */
if (!("toJSON" in Headers.prototype)) {
    Object.defineProperty(Headers.prototype, "toJSON", {
        // eslint-disable-next-line id-denylist -- the receiver is the whole point of a prototype method
        value(this: Headers): Record<string, string> {
            return Object.fromEntries(this.entries());
        },
    });
}

applyTestEnvironment();

/*
 * Top-level await, not `void (async () => ...)()`: the latter lets the setup module finish
 * evaluating before the container exists, so every test races the boot and a failure surfaces as
 * an unhandledRejection instead of a red suite.
 */
await container.setUp();
