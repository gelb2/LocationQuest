// 정본: [웹 구조](../../../WEB-ARCHITECTURE-CANON.md)
// 편집기가 건물 하나의 설정을 바꿔 그려 보는 일. 옛 조각은 그대로 서 있고, 새 조각은 화면 밖에서 다 지은 뒤 한 장에서 바꾼다.

/** `tiles` 는 열린 조각이고 `held(key)` 는 그 건물이 든 열린 조각이다. `build(id)` 는 새 조각을 화면 밖에서 짓기 시작하고, `ready(tile)` 은 다 지어 다 올렸는지 답한다.
 * `close(tile)` 은 조각을 걷고, `shown(tile)` 은 옛 조각의 자리에 넣은 새 조각을 보이게 한다.
 * `slots` 는 지도의 자리다. 화면 밖에서는 `newSlot()` 으로 처음 바꿀 때 하나만 만든 여벌 자리에 짓고, 세울 때 옛 조각의 자리와 맞바꾼다. */
export function tileDrafts({ tiles, slots, newSlot, held, build, ready, close, shown }) {
  const spares = [];
  // 조각마다 시험하는 설정. 편집기가 null 을 보낼 때까지 발행한 설정을 대신한다.
  const drafts = new Map();
  // 화면 밖에서 짓고 있는 조각, 그 조각이 답할 바꾸기, 짓는 동안 온 마지막 바꾸기. 모두 조각의 번호로 찾는다.
  const making = new Map(), answering = new Map(), waiting = new Map();
  let listener;
  function start(id, asked) {
    let slot = spares.find(each => !each.tile);
    if (!slot) spares.push(slot = newSlot());
    const tile = build(id, slot);
    if (tile) { making.set(id, tile); answering.set(id, asked); }
    else listener?.(asked.key, asked.seq, null);
  }
  function leave(id) {
    const last = waiting.get(id) ?? answering.get(id);
    making.delete(id);
    answering.delete(id);
    waiting.delete(id);
    return last;
  }
  function swap(tile) {
    const old = tiles.get(tile.id);
    close(old);
    tiles.set(tile.id, tile);
    slots[slots.indexOf(old.slot)] = tile.slot;
    spares[spares.indexOf(tile.slot)] = old.slot;
    const works = tile.backstage;
    tile.backstage = undefined;
    works.forEach(work => work());
    shown(tile);
  }
  return {
    spares,
    /** 조각이 화면에 선 뒤에 할 일. 화면 밖에서 짓는 조각은 설 때까지 모아 둔다. */
    onStage(tile, work) { if (tile.backstage) tile.backstage.push(work); else work(); },
    /** 열린 조각과 화면 밖에서 짓는 조각. */
    everyTile: () => making.size ? [...tiles.values(), ...making.values()] : tiles.values(),
    /** 조각에서 시험하는 설정. */
    of: id => drafts.get(id),
    making,
    /** 건물 하나를 시험 설정으로 다시 그린다. null 이면 발행한 설정이다. 짓는 중에 온 것은 마지막 하나만 이어서 짓는다. */
    redraw(key, draft, seq) {
      const old = held(key);
      if (!old) return false;
      const { id } = old, entries = { ...drafts.get(id) }, asked = { key, seq };
      if (draft === null) delete entries[key]; else entries[key] = draft;
      if (Object.keys(entries).length) drafts.set(id, entries); else drafts.delete(id);
      if (making.has(id)) waiting.set(id, asked); else start(id, asked);
      return true;
    },
    /** 다 지은 조각을 세우고 편집기에 알린다. 화면을 그리기 전에 장마다 부른다. */
    step() {
      for (const [id, tile] of making) {
        if (tile.state === 'failed') {
          const last = leave(id);
          close(tile);
          listener?.(last.key, last.seq, null);
        } else if (ready(tile)) {
          const asked = answering.get(id), next = waiting.get(id);
          leave(id);
          swap(tile);
          listener?.(asked.key, asked.seq, tile.use.list().find(row => row.key === asked.key) ?? null);
          if (next) start(id, next);
        }
      }
    },
    /** 화면 밖의 조각을 처음부터 다시 짓는다. 짓고 있지 않으면 거짓이다. */
    again(id) {
      if (!making.has(id)) return false;
      const tile = making.get(id), last = leave(id);
      close(tile);
      start(id, last);
      return true;
    },
    /** 서 있던 조각이 떠난다. 짓던 것도 버린다. */
    left(tile) {
      const half = making.get(tile.id);
      if (!half) return;
      const last = leave(tile.id);
      close(half);
      listener?.(last.key, last.seq, null);
    },
    onDrawn(next) { listener = next; },
  };
}
