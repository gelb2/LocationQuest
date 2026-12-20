// 정본: [첫 운영 방식](../../../INFRASTRUCTURE-MIGRATION-CANON.md#2-첫-운영-방식과-공급사-의존성)
import 'server-only'
import { createHash } from 'node:crypto'
import { onCloudflare } from './host.mjs'
import { Pool, type QueryConfig, type QueryResult, type QueryResultRow } from 'pg'

// The Next.js build copies this module into several bundles, and each copy made its own pool. Keeping the pool on the process makes `connections` the limit per server.
const shared = globalThis as typeof globalThis & { locationquestPool?: Pool }
const connections = 4

function connectionLost(error: Error & { code?: string }) {
  return ['57P01', 'ECONNRESET', 'EPIPE'].includes(error.code ?? '') || /^(?:Connection terminated|Network connection lost)/u.test(error.message)
}

export function db() {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) throw new Error('DATABASE_URL is required')
  if (shared.locationquestPool) return shared.locationquestPool
  const pool = new Pool({
    connectionString,
    max: connections,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 5_000,
  })
  // A suspended database closes idle connections. pool.query sends once: a write whose answer was lost may have been applied, and
  // sending it again applied it twice (2026-12-13 audit C01). Only read() below sends again.
  // In a worker the socket reports an error when the pool itself closes it after its idle time; that one carries no code.
  pool.on('error', error => {
    if ('code' in error || !onCloudflare) console.error('Idle database connection closed', 'code' in error ? error.code : error.name)
  })
  shared.locationquestPool = pool
  return pool
}

/**
 * A read that changes nothing, sent again when the connection it picked was closed under it (up to `connections` more times). Only
 * statements that write nothing come here: SELECT of tables and views, never a function that records or a FOR UPDATE.
 */
export async function read<Row extends QueryResultRow>(query: string | QueryConfig, values?: unknown[]): Promise<QueryResult<Row>> {
  for (let left = connections; ; left -= 1) {
    try {
      return await db().query<Row>(query, values)
    } catch (error) {
      if (!left || !connectionLost(error as Error)) throw error
    }
  }
}

const names = new Map<string, string>()

/**
 * A fixed read that pages send on every visit, as a named statement. Each connection then parses and plans it once.
 * Planning took about five times as long as running the course list queries. Name the selected columns: after a migration
 * adds a column, `SELECT *` would change the result of a statement a connection has already prepared, and PostgreSQL refuses it.
 * [참가자 첫 화면](../../../INFRASTRUCTURE-MIGRATION-CANON.md#참가자-동시-접속)
 */
export function readNamed<Row extends QueryResultRow>(text: string, values: unknown[]) {
  let name = names.get(text)
  if (!name) names.set(text, name = 'lq_' + createHash('sha256').update(text).digest('hex').slice(0, 20))
  return read<Row>({ name, text, values })
}
