import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/database/schema/index.ts',
  out: './drizzle',
  dbCredentials: { url: process.env.DATABASE_URL ?? 'postgres://sifte:sifte_dev@localhost:55432/sifte' },
  extensionsFilters: ['postgis'],
  strict: true,
});
