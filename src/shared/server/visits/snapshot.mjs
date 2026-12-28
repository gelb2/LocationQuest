// 정본: [방문 통계](../../../../OPERATOR-SECURITY-CANON.md#방문-통계)
// Receipt, one-time handoff and the live check use the same closed list of cumulative values.
export const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/u
export const sources = ['direct', 'search', 'social', 'internal', 'other']
const bounds = { explore: 1, battle: 1, view2d: 10000, view3d: 10000, armory: 10000, seconds: 86400, frames: 86400000, ms: 86400000, slow: 86400000 }
export const snapshotKeys = ['page', 'day', ...Object.keys(bounds)]
export function validSnapshot(data) {
  if (!data || typeof data.page !== 'string' || !uuid.test(data.page) ||
      typeof data.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/u.test(data.day)) return false
  for (const [key, max] of Object.entries(bounds)) {
    if (!Number.isInteger(data[key]) || data[key] < 0 || data[key] > max) return false
  }
  return data.slow <= data.frames && (data.frames > 0) === (data.ms > 0) &&
    (data.explore || !(data.view2d || data.view3d)) && (data.battle || !data.armory) &&
    Boolean(data.explore || data.battle || !(data.seconds || data.frames))
}
