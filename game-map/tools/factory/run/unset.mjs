// 정본: [지형 데이터와 렌더러 인계](../../../../design/TERRAIN-DATA-CANON.md)
// 굽고 나면 조각에 설 건물과 외벽 설정이 있는 건물의 번호를 맞대어, 설정 없이 서게 될 건물을 모두 찾는다. 자료를 쓰기 전에 부른다.
/**
 * @param {string[]} ids 볼 조각
 * @param {{ standing: (id: string) => { id: string, sourceId: string }[], raised: { key: string, tile: string }[], gone: Set<string>, drops: { id: string, tile: string }[], fresh: Map<string, { tile: string }>, have: (id: string) => object, made: (id: string) => object, valid: (value: object) => boolean }} from
 *   standing 지금 선 도형, raised 새로 세울 건물, gone 새 건물 자리에서 뺄 번호, drops 뺄 겹친 도형, fresh 설정을 통째로 새로 받을 건물, have 지금 설정, made 새로 만든 설정
 */
export function unsetBuildings(ids, { standing, raised, gone, drops, fresh, have, made, valid }) {
  const dropped = new Set(drops.map(one => `${one.tile} ${one.id}`)), up = Map.groupBy(raised, one => one.tile), found = [];
  for (const id of ids) {
    const keys = new Set([...standing(id).filter(item => !gone.has(item.sourceId) && !dropped.has(`${id} ${item.id}`)).map(item => item.sourceId), ...(up.get(id) ?? []).map(one => one.key)]), now = have(id);
    for (const key of keys) {
      const isNew = fresh.has(key), value = isNew ? made(fresh.get(key).tile)[key] : now[key];
      if (!value || (isNew && !valid(value))) found.push({ tile: id, key, 새설정: isNew });
    }
  }
  return found;
}
