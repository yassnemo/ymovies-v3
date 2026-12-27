import { Pool, neon, neonConfig } from '@neondatabase/serverless';
import { drizzle as drizzleHttp } from 'drizzle-orm/neon-http';
import { drizzle as drizzlePool } from 'drizzle-orm/neon-serverless';
import ws from 'ws';
import * as schema from '#shared/schema.ts';

if (!process.env.DATABASE_URL) {
  throw new Error(
    'DATABASE_URL must be set. Did you forget to provision a database?'
  );
}
// Strip channel_binding=require from pooler URLs — PgBouncer doesn't support it
const dbUrl = new URL(process.env.DATABASE_URL);
dbUrl.searchParams.delete('channel_binding');

function pooledDatabase() {
  neonConfig.webSocketConstructor = ws;
  const pool = new Pool({
    connectionString: dbUrl.href,
    connectionTimeoutMillis: 10000,
    idleTimeoutMillis: 30000,
    max: 5
  });
  pool.query('SELECT 1').catch(() => {
    console.warn('[Database] Initial connection failed.');
  });
  return drizzlePool({ client: pool, schema });
}

// Workers cannot share an open socket across requests. Neon HTTP uses fetch per query.
export const db =
  import.meta.env.MODE === 'cloudflare'
    ? drizzleHttp({ client: neon(dbUrl.href), schema })
    : pooledDatabase();
