// 정본: [수집과 적재](../../../../SOURCE-PIPELINE-CANON.md#수집과-적재)
/** 파일로 두던 앞선 자료를 첫 판본으로 옮긴다. 이미 옮겼거나 수집한 적이 있으면 하지 않는다. */
export function carry(store, { sources: state = {} }, sources, day) {
  const mine = sources.filter(({ id }) => Object.keys(state[id]?.rows ?? {}).length);
  if (!mine.length || store.get('SELECT 1 AS yes FROM runs')) return 0;
  const { run, owner } = store.openRun({ key: 'import', day, trigger: 'import', sources: mine.map(({ id, by, list }) => ({ id, name: typeof by === 'object' ? by.ko : by, list, site: id, url: list, kind: 'list' })) });
  let moved = 0;
  for (const { id } of mine) {
    const kept = state[id].rows, { task } = store.lease(run.id, id, () => 60), offs = [];
    const rows = Object.entries(kept).map(([key, { address, title, off, offBy, seen, read, note, from, missed, names, links, ...facts }]) => ({ id: key, address, title, data: { title, address, carried: { title, ...facts } } }));
    store.atomic(() => {
      for (const { itemId, id: key } of store.saveRows(task, { url: task.url, text: JSON.stringify(kept), type: 'application/json' }, rows)) if (kept[key].off) offs.push({ id: itemId, off: kept[key].off, offBy: kept[key].offBy, start: kept[key].start, end: kept[key].end });
      store.finish(task, {});
    });
    store.settle(run.id, id, { marks: offs }); moved += rows.length;
  }
  store.closeRun(run.id, owner);
  return moved;
}
