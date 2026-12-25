// 정본: [방문 통계](../../../OPERATOR-SECURITY-CANON.md#방문-통계)
import 'server-only'
import { visitCounts, type VisitDay } from '@/shared/server/visits'

/** Today's row for the dashboard. The dashboard opens without it when the counts cannot be read. */
export async function visitsToday(): Promise<VisitDay | undefined> {
  try { return (await visitCounts(7))?.days.at(-1) } catch (error) {
    console.error('Visit counts could not be read', error instanceof Error ? error.name : typeof error)
  }
}
export { visitCounts }
