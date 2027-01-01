import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

const sqlHost = process.env.SQL_HOST;
const sslCa = process.env.SQL_SSL_CA?.replace(/\\n/g, '\n');
const ssl = sslCa
  ? { ca: sslCa, rejectUnauthorized: true }
  : process.env.SQL_SSL === 'true'
    ? { rejectUnauthorized: true }
    : undefined;

if (process.env.VERCEL && !ssl) {
  throw new Error('Set SQL_SSL=true or SQL_SSL_CA for TLS-protected PostgreSQL connections on Vercel.');
}

if (process.env.VERCEL) {
  if (!sqlHost) {
    throw new Error('SQL_HOST must be set for PostgreSQL connections on Vercel.');
  }
  if (!sqlHost.toLowerCase().endsWith('.neon.tech')) {
    throw new Error('SQL_HOST must use a Neon hostname ending in .neon.tech on Vercel.');
  }
  if (!sqlHost.toLowerCase().includes('-pooler')) {
    throw new Error('Vercel SQL_HOST must use the pooled Neon hostname.');
  }
  if (sqlHost.toLowerCase().startsWith('/')) {
    throw new Error('Cloud SQL socket paths are not supported by Neon PostgreSQL configuration.');
  }
}

declare global {
  var _postgresPool: Pool | undefined;
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool({
      host: sqlHost,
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
