import { defineConfig } from "drizzle-kit";

import { databaseConnectionFromEnvironment } from "./src/database/environment.js";

export default defineConfig({
    dialect: "postgresql",
    schema: "./src/database/schema/index.ts",
    out: "./drizzle",
    dbCredentials: databaseConnectionFromEnvironment(),
    strict: true,
    verbose: true,
});
