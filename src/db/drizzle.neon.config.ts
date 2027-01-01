import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';

dotenv.config({ path: '.env.neon.local' });
dotenv.config();

const directDatabaseUrl = process.env.DIRECT_DATABASE_URL;

if (!directDatabaseUrl) {
  throw new Error('DIRECT_DATABASE_URL must be set.');
}

let databaseUrl: URL;
try {
  databaseUrl = new URL(directDatabaseUrl);
} catch {
  throw new Error('DIRECT_DATABASE_URL must be a valid PostgreSQL connection URL.');
}

if (databaseUrl.protocol !== 'postgresql:' && databaseUrl.protocol !== 'postgres:') {
  throw new Error('DIRECT_DATABASE_URL must use the PostgreSQL protocol.');
}

const hostname = databaseUrl.hostname.toLowerCase();
const encodedSocketPath = `${databaseUrl.searchParams.get('host') ?? ''}`.toLowerCase();
if (
  hostname.startsWith('/')
  || hostname.includes('cloudsql')
  || encodedSocketPath.startsWith('/')
  || encodedSocketPath.includes('cloudsql')
) {
  throw new Error('DIRECT_DATABASE_URL must not use a Cloud SQL socket path.');
}
if (!hostname.endsWith('.neon.tech')) {
  throw new Error('DIRECT_DATABASE_URL must use a direct Neon hostname ending in .neon.tech.');
}
if (hostname.includes('-pooler')) {
  throw new Error('DIRECT_DATABASE_URL must use the direct Neon hostname, not a -pooler hostname.');
}

const sslMode = databaseUrl.searchParams.get('sslmode')?.toLowerCase();
if (!sslMode || !['require', 'verify-ca', 'verify-full'].includes(sslMode)) {
  throw new Error('DIRECT_DATABASE_URL must include sslmode=require or a verified SSL mode.');
}

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url: directDatabaseUrl,
  },
  verbose: true,
});
