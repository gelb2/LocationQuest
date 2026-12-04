import 'server-only'
import { Pool } from 'pg'

let pool: Pool | undefined

export function db() {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) throw new Error('DATABASE_URL is required')
  if (pool) return pool
  pool = new Pool({
    connectionString,
    max: 4,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 5_000,
  })
  // A suspended database closes idle connections. The next query opens a new one.
  pool.on('error', error => console.error('Idle database connection closed', 'code' in error ? error.code : error.name))
  return pool
}
