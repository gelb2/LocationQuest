import 'server-only'
import { Pool } from 'pg'

let pool: Pool | undefined

export function db() {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) throw new Error('DATABASE_URL is required')
  pool ??= new Pool({
    connectionString,
    max: 4,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 2_000,
    statement_timeout: 3_500,
    lock_timeout: 1_500,
  })
  return pool
}
