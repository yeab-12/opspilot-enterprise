import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

const sslCa = process.env.SQL_SSL_CA?.replace(/\\n/g, '\n');
const ssl = sslCa
  ? { ca: sslCa, rejectUnauthorized: true }
  : process.env.SQL_SSL === 'true'
    ? { rejectUnauthorized: true }
    : undefined;

if (process.env.VERCEL && !ssl) {
  throw new Error('Set SQL_SSL=true or SQL_SSL_CA for TLS-protected PostgreSQL connections on Vercel.');
}

declare global {
  var _postgresPool: Pool | undefined;
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool({
      host: process.env['SQL_HOST'],
      user: process.env['SQL_USER'],
      password: process.env['SQL_PASSWORD'],
      database: process.env['SQL_DB_NAME'],
      ssl,
      max: 10,
      connectionTimeoutMillis: 15000,
    });

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });
