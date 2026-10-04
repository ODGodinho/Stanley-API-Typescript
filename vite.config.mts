import { coverageConfigDefaults, defineConfig } from "vitest/config";

const coverage100 = 100;
const coverageBranchMinimum = 80;

const vite = defineConfig({
    resolve: {
        tsconfigPaths: true,
    },
    test: {
        globals: true,
        coverage: {
            enabled: true,
            provider: "istanbul",
            watermarks: {
                branches: [ coverageBranchMinimum, coverage100 ],
                functions: [ coverage100, coverage100 ],
                lines: [ coverage100, coverage100 ],
                statements: [ coverage100, coverage100 ],
            },
            thresholds: {
                lines: 100,
                functions: 100,
                statements: 100,
                branches: coverageBranchMinimum,
            },

            /*
             * Only this repo's own source is measured. Without an explicit `include`, a linked
             * workspace dependency resolves to its real path outside `node_modules/`, so the
             * default exclude does not catch it and the whole package gets instrumented.
             */
            include: [ "src/**" ],
            exclude: [
                ...coverageConfigDefaults.exclude,
                "src/index.ts",
                "src/database/DatabaseSeeder.ts",
                "src/database/Seeders/**",
                "src/database/helpers.ts",
                "src/database/schema/**",
            ],
        },
        projects: [
            {
                test: {
                    name: "unit",
                    globals: true,
                    include: [ "tests/unit/**/*.test.ts" ],
                    setupFiles: [ "./tests/setup/unit.setup.ts" ],
                },
            },
            {
                test: {
                    name: "integration",
                    globals: true,
                    include: [ "tests/integration/**/*.test.ts" ],
                    setupFiles: [ "./tests/setup/unit.setup.ts" ],
                    fileParallelism: false,
                    testTimeout: 30_000,
                },
            },
        ],
    },
});

export default vite;
