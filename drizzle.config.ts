// 정본: [운영 DB 마이그레이션](INFRASTRUCTURE-MIGRATION-CANON.md#운영-db-마이그레이션)
// The SQL files in db/migrations and their journal are applied by drizzle's migrator. `npm run db:migrate` runs it together with
// the runtime grants on one connection; `drizzle-kit migrate` alone uses the same folder and record table but skips the grants.
import { defineConfig } from 'drizzle-kit'

export default defineConfig({
  dialect: 'postgresql',
  out: './db/migrations',
  dbCredentials: { url: process.env.DATABASE_URL ?? '' },
  migrations: { schema: 'drizzle', table: '__drizzle_migrations', prefix: 'none' },
})
