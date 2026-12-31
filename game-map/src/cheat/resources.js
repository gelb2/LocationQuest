// 정본: [치트 검증판](../../../design/BATTLE-CANON.md#치트-검증판)
const sumBytes = value => typeof value === 'number' ? value : value && typeof value === 'object' ? Object.values(value).reduce((sum, item) => sum + (sumBytes(item) ?? 0), 0) : null;
const numeric = (source, keys) => source ? Object.fromEntries(keys.filter(key => Number.isFinite(source[key])).map(key => [key, source[key]])) : null;
const poolKeys = ['held', 'surplusHeld', 'free', 'reused', 'reusedBytes', 'made', 'madeBytes', 'returned', 'dropped'];
const lineLimit = 1500;

export function resourceLine(phase, state, info, resources, battle) {
  const { page, worker } = battle?.mapBuffers?.() ?? {};
  const record = {
    phase, clock: state.clock, wave: state.wave, alive: state.alive, buildings: state.buildings,
    geometries: info?.memory?.geometries ?? resources?.map?.geometries ?? null,
    textures: info?.memory?.textures ?? resources?.map?.textures ?? null,
    programs: info?.programs?.length ?? resources?.map?.programs ?? null,
    tiles: resources?.map?.tiles ?? null,
    heldBytes: sumBytes(resources?.map?.heldBytes),
    propBytes: sumBytes(resources?.map?.propBytes),
    shelf: resources?.shelf ?? null,
    soundtrack: resources?.soundtrack ?? null,
    buffers: { page: numeric(page, poolKeys), worker: numeric(worker, poolKeys) },
    arrays: numeric(battle?.world?.arrays?.(), ['awake', 'bytes', 'reads', 'readBytes']),
    cuts: numeric(battle?.field?.cutsAhead?.(), ['asked', 'used', 'late', 'dropped', 'failed', 'waiting', 'shelf', 'held']),
    cutWork: numeric(battle?.field?.cutWorkCounts?.(), ['vertices', 'used', 'peak', 'records', 'borrowed', 'short']),
    workers: battle?.workers?.() ?? null,
  };
  const prefix = '[자원] ', line = prefix + JSON.stringify(record);
  if (line.length <= lineLimit) return line;
  // 긴 누적 수치가 겹쳐도 현재 메모리와 대기 작업의 집계를 iOS에 남긴다.
  record.buffers = { page: numeric(page, ['held', 'surplusHeld']), worker: numeric(worker, ['held', 'surplusHeld']) };
  record.shelf = numeric(record.shelf, ['held', 'blobs', 'blobBytes', 'blobLimit']);
  record.cuts = numeric(record.cuts, ['waiting', 'shelf', 'held']);
  const compact = prefix + JSON.stringify(record);
  if (compact.length <= lineLimit) return compact;
  return prefix + JSON.stringify({ phase: typeof phase === 'string' ? phase.slice(0, 64) : undefined, truncated: true });
}
