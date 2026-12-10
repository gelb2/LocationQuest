import 'server-only'
import { db } from '../postgres'

const ttl = 30_000
type Snapshot = { until: number; version: Promise<number> }
const shared = globalThis as typeof globalThis & { locationquestAccessVersion?: Snapshot }

export async function readAccessSettings() {
  const { rows: [row] } = await db().query<{ version: number; changedAt: Date }>(
    'SELECT version, changed_at AS "changedAt" FROM site_access_settings WHERE singleton')
  if (!row) throw new Error('Site access settings are missing')
  return row
}

export function currentAccessVersion() {
  const now = Date.now()
  const previous = shared.locationquestAccessVersion
  if (previous && previous.until > now) return previous.version

  const snapshot: Snapshot = {
    until: now + ttl,
    version: readAccessSettings().then(row => row.version).catch(error => {
      if (shared.locationquestAccessVersion === snapshot) invalidateAccessVersion()
      throw error
    }),
  }
  shared.locationquestAccessVersion = snapshot
  return snapshot.version
}

export function invalidateAccessVersion() {
  delete shared.locationquestAccessVersion
}
