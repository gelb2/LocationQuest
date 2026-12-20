import 'server-only'
import { revalidateTag, unstable_cache } from 'next/cache'
import { deploymentName } from './host.mjs'
import { read, readNamed } from './postgres'

const shared = unstable_cache(async (text: string, values: unknown[]) => (await read(text, values)).rows,
  [process.env.VERCEL_DEPLOYMENT_ID ?? deploymentName() ?? String(process.pid)], { revalidate: 1800, tags: ['visitors'] })

/**
 * Everyone without an account sees the same rows, so those are read once in half an hour.
 * Link previews and crawlers then let the database sleep.
 */
export async function rowsFor<Row>(accountId: string | null, text: string, values: unknown[]): Promise<Row[]> {
  return accountId ? (await readNamed<Row & object>(text, values)).rows : shared(text, values) as Promise<Row[]>
}

/** Something visitors see has changed. */
export const refreshVisitors = () => revalidateTag('visitors', { expire: 0 })
