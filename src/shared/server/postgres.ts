// 정본: [첫 운영 방식](../../../INFRASTRUCTURE-MIGRATION-CANON.md#2-첫-운영-방식과-공급사-의존성)
import 'server-only'
import { Pool } from 'pg'

let pool: Pool | undefined
const connections = 4

function connectionLost(error: Error & { code?: string }) {
  return ['57P01', 'ECONNRESET', 'EPIPE'].includes(error.code ?? '') || error.message.startsWith('Connection terminated')
}

export function db() {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) throw new Error('DATABASE_URL is required')
  if (pool) return pool
  pool = new Pool({
    connectionString,
    max: connections,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 5_000,
  })
  // A suspended database closes idle connections. A query that still picked one of them is sent again.
  pool.on('error', error => console.error('Idle database connection closed', 'code' in error ? error.code : error.name))
  const send = pool.query.bind(pool) as (...query: unknown[]) => Promise<unknown>
  const query = async (...values: unknown[]) => {
    for (let left = connections; ; left -= 1) {
      try {
        return await send(...values)
      } catch (error) {
        if (!left || !connectionLost(error as Error)) throw error
      }
    }
  }
  pool.query = query as typeof pool.query
  return pool
}
