import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";

import type * as schema from "#database/schema/index.js";

/** The runtime database handle: a Drizzle instance bound to a pg Pool. */
export type Database = NodePgDatabase<typeof schema> & { $client: Pool };
