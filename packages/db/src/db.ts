import { drizzle } from "drizzle-orm/neon-serverless";
import { drizzle as drizzleNodePostgres } from "drizzle-orm/node-postgres";
import { isLocalDatabaseUrl } from "./localDatabase";
import * as schema from "./schema";

function createNeonDb() {
  return drizzle({
    schema,
    // biome-ignore lint/style/noNonNullAssertion: <explanation>
    connection: process.env.DATABASE_URL!,
    ws: WebSocket,
  });
}

type Database = ReturnType<typeof createNeonDb>;

/**
 * The Neon driver talks to Postgres over a WebSocket, which a plain local
 * Postgres does not offer, so local databases use node-postgres instead. Both
 * drivers expose the same query API and a `pg`-compatible pool.
 */
function createLocalDb(): Database {
  const db = drizzleNodePostgres({
    schema,
    // biome-ignore lint/style/noNonNullAssertion: <explanation>
    connection: process.env.DATABASE_URL!,
  });

  // Without a listener, stopping the local database crashes the dev server.
  db.$client.on("error", (error) => {
    console.error("Local database connection lost:", error.message);
  });

  return db as unknown as Database;
}

/**
 * Create a database client with its own connection pool.
 *
 * The shared `db` below is a module-level pool and is safe on the Node.js
 * runtime. Create a fresh client when a pooled connection failed or hung, and
 * call `pool.end()` once the operation is done.
 */
export function createDb() {
  const db = isLocalDatabaseUrl(process.env.DATABASE_URL)
    ? createLocalDb()
    : createNeonDb();

  return {
    db,
    pool: db.$client,
  };
}

const defaultDb = createDb();

export const db = defaultDb.db;
