// 검사 명령과 발행 명령이 같은 기준으로 실패해야 한다.
export function failures(summary, expectedTiles = summary.tiles, keys) {
  const errors = [...(summary.errors ?? [])];
  const completed = new Set(summary.tiles);
  if (completed.size !== expectedTiles.length || summary.tiles.length !== expectedTiles.length ||
      expectedTiles.some(tile => !completed.has(tile) || !summary.hashes[tile])) errors.push('요청한 조각 검사를 전부 끝내지 못했다');
  for (const key of keys ?? []) if (!summary.keys?.includes(key)) errors.push('검사한 건물이 없다 ' + key);
  if (!Number.isInteger(summary.total) || summary.total !== summary.통과 || summary['뒤로 보냄'] ||
      Object.values(summary.fail).some(Boolean)) errors.push('반려 또는 미통과 건물이 있다');
  if (summary.duplicateModels.length) errors.push('서로 다른 건물에 같은 모형이 있다');
  if (summary.factsHash.changed) errors.push('검사 도중 대조표가 바뀌었다');
  return errors;
}
export function assertAccepted(tile, report, expectedKeys, { partial = false } = {}) {
  if (report.tile !== tile || Boolean(report.partial) !== partial) throw new Error('검증 범위가 다르다 ' + tile);
  const keys = new Set(expectedKeys);
  if (keys.size !== Object.keys(report.buildings).length) throw new Error('검사 수가 다르다 ' + tile);
  for (const key of keys) {
    const result = report.buildings[key];
    if (!result || result.state !== '통과' || !result.sig || !Object.keys(result.checks).length ||
        Object.values(result.checks).some(test => test?.ok === false)) throw new Error('검사에 통과하지 않은 건물 ' + key);
  }
}
