import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/database/schema/index.ts',
  out: './drizzle',
  dbCredentials: { url: process.env.DATABASE_URL ?? 'postgres://kendli:kendli_dev@localhost:55432/kendli' },
  extensionsFilters: ['postgis'],
  strict: true,
});
