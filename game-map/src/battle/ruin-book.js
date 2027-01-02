// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
// 무너진 건물의 기록. 조각이 닫혀도 남아서, 다시 열리면 그 건물을 짓지 않고 같은 잔해를 놓는다.
import { field } from '../../../game-mode/src/field/hook.js';
import { record } from './building-record.js';
import { hooks } from './hooks.js';
import { erase, houseBox } from './ruin-merged.js';
import { crownBox } from './shadow-patch.js';

/** `props` 는 벽에 달린 것, `rubble` 은 잔해(ruin-rubble.js)다. */
export function ruinBook(props, rubble) {
  const book = new Map();   // 건물 열쇠 → 무너진 건물
  /** 가게 앞면·간판과 벽에 달린 것을 지운다. */
  function strip(b) {
    b.bare = true;
    const { tile } = b, [w, n, e, s] = b.box;
    props.drop(tile, [w - 1, n - 1, e + 1, s + 1], (x, z) => field.gap(b, x, z) < 1.1 && !field.cellOf(x, z).some(o => o !== b && !o.isDeck && o.state === 'intact' && field.gap(o, x, z) < field.gap(b, x, z)));
  }
  return {
    strip,
    find: (tile, id) => book.get(tile.id + '|' + id),
    /** 앞 화면에서 무너진 건물이면 무너진 채로 적는다. 다시 열린 조각과 같은 길로 잔해를 놓는다. */
    recall(tile, item) {
      const special = hooks.carried.get(tile.id + '|' + item.id);
      if (special === undefined) return undefined;
      const b = record(tile, item);
      Object.assign(b, { state: 'ruined', hp: 0, bare: true, special });
      book.set(b.key, b);
      return b;
    },
    /** 화면을 다시 열 때 이어받는 값. */
    checkpoint() {
      const tiles = {}, models = [];
      for (const [tile, ids] of hooks.fallen) if (ids.size) tiles[tile] = [...ids];
      for (const b of book.values()) if (b.special) models.push(b.key);
      // 아직 열지 않은 조각의 것은 앞에서 받은 대로 넘긴다.
      for (const [key, special] of hooks.carried) if (special && !book.has(key)) models.push(key);
      return { name: hooks.name, tiles, models };
    },
    has: b => book.has(b.key),
    all: () => book.values(),
    /** 되돌리기. 앞 화면에서 받았지만 아직 열지 않은 조각의 것도 잊는다. */
    clear() {
      book.clear();
      for (const key of hooks.carried.keys()) { const cut = key.indexOf('|'); hooks.fallen.get(key.slice(0, cut))?.delete(key.slice(cut + 1)); }
      hooks.forget();
    },
    /** 무너지는 순간: 벽에 달린 것까지 지우고 기록에 남긴다. */
    write(b) {
      const { tile, item } = b;
      // 떼어 낸 뒤에 들어온 벽과 지붕까지 지운다. 이미 지운 구간은 `saved` 가 거른다.
      erase(tile, item.id, () => true, b.saved);
      if (!b.bare) strip(b);
      const shaded = houseBox(b);
      // 옥상 정원의 나무
      if (b.special) for (const row of tile.planting?.fell((px, pz) => field.gap(b, px + tile.offset[0], pz + tile.offset[1]) < .2) ?? []) crownBox(shaded, row, tile.offset);
      tile.replaced.add(item.id);
      tile.special = undefined;
      if (!hooks.fallen.has(tile.id)) hooks.fallen.set(tile.id, new Set());
      hooks.fallen.get(tile.id).add(item.id);
      book.set(b.key, b);
      b.shadeTurn = undefined;
      field.shade(shaded);
    },
    /** 되돌린 건물을 지도가 다시 짓게 한다. 무너지며 적은 것만 뺀다. 모형이 선 자리의 표시를 지우면 다음에 맞을 때 보통 건물이 선다. */
    erase(b) {
      if (hooks.fallen.get(b.tile.id)?.delete(b.item.id)) b.tile.replaced.delete(b.item.id);
      b.tile.special = undefined;
    },
    /** 조각이 닫힌 뒤 남길 것만 둔다. 층 묶음은 부르는 쪽이 먼저 내려놓는다. */
    shelve(b) {
      const { id, offset } = b.tile;
      Object.assign(b, { rubbleMesh: null, craters: [], saved: null, model: null, tile: { id, offset, state: 'gone', replaced: new Set() } });
    },
    /** 다시 열린 조각에 잔해를 놓는다. */
    regrow(b) {
      if (b.rubbleMesh || b.state !== 'ruined' || b.tile.state === 'gone') return;
      b.rubbleMesh = rubble.build(b);
      rubble.sweep(b);
    },
  };
}
