// 정본: [다리 기둥 밀기](../../design/BATTLE-CANON.md#다리-기둥-밀기)
// 그림에 남은 교각과 실제로 차체를 막는 교각을 가른다. 소리·이펙트는 쓰지 않는다.
import { registerHooks } from 'node:module';
import { Group, MeshBasicMaterial } from 'three';
import { deckThickness } from '../../game-map/src/mapped/bridge-details.js';
import { roadIsFootpath } from '../../game-map/src/mapped/road-roles.js';
import { supportSteps } from '../../game-map/src/world-real/bridge-supports.js';
import { drain } from '../../game-map/src/world-real/steps.js';
import { viaductSteps } from '../../game-map/src/world-real/viaducts.js';
import { underDeck } from '../../game-map/src/battle/deck-gap.js';

export async function contacts() {
  const fake = 'data:text/javascript,' + encodeURIComponent(`
    export const audio = {}, field = {}, tankRoot = {}, late = {}, crushedWrecks = [], enemies = [];
    export const rubbleMat = {}, spawnBuildingDebris = () => {}, spawnFloorDust = () => {};
  `);
  const fixture = registerHooks({ resolve(id, ctx, next) {
    if (id.startsWith('../../../game-mode/src/') && /\/(audio\/index|field\/hook|tank\/hull|late|enemies\/assets|world\/buildings)\.js$/.test(id)) return { shortCircuit: true, url: fake };
    return next(id, ctx);
  } });
  const { field } = await import(fake);
  const { wireGround, gap } = await import('../../game-map/src/battle/ground.js');
  const { wireDecks } = await import('../../game-map/src/battle/decks.js');
  const { walkColumns } = await import('../../game-map/src/battle/deck-foot.js');
  const { standingPiers } = await import('../../game-map/src/battle/pier-stand.js');
  fixture.deregister();
  const mat = new MeshBasicMaterial(), mats = { bridge: mat, deck: mat, laneWhite: mat, laneYellow: mat, darkMetal: mat };
  field.tiles = new Map();
  wireGround({ frame: { size: 960, half: 480 } });
  wireDecks(null, { mats });
  const cells = field.cellOf;
  function columns(real, groups, before) {
    const tile = { ...real, piers: undefined };
    // 예전 전투의 칸에는 거리 층 육교가 없었다. 같은 높이로 겹친 보행 고가가 그 기둥으로 잘못 잡히지 않게 한다.
    field.cellOf = before ? (x, z) => cells(x, z).filter(b => !b.bridge.foot) : cells;
    const posts = standingPiers(), records = new Map();
    for (const group of groups) posts.join(tile, group);
    for (const pier of tile.piers) {
      const owners = new Set();
      for (const head of pier.heads) for (const b of field.cellOf(head.x, head.z)) {
        const y = b.topAt ? b.topAt(head.x, head.z) - b.depth : b.deckY - deckThickness;
        if (gap(b, head.x, head.z) < head.r && Math.abs(y - head.top) < underDeck) owners.add(b.bridge);
      }
      for (const c of pier.columns) {
        const blocks = posts.stands(c);
        for (const bridge of owners) {
          if (!records.has(bridge)) records.set(bridge, { columns: 0, blockingColumns: 0 });
          const row = records.get(bridge);
          row.columns++;
          if (blocks) row.blockingColumns++;
        }
      }
    }
    posts.leave(tile);
    field.cellOf = cells;
    return records;
  }
  return (id, data, terrainAt, roadAt, rows) => {
    if (!rows.length) return;
    const supports = new Group(), viaducts = new Group(), walk = new Group();
    drain(supportSteps(supports, data, terrainAt, [...data.mobility.bikePaths, ...data.mobility.roads.filter(roadIsFootpath)], mats));
    drain(viaductSteps(viaducts, data, terrainAt, mats));
    const tile = { id, data, terrainAt, roadAt, offset: [0, 0] };
    field.land = roadAt;
    field.openDecks(tile);
    walk.userData.piers = walkColumns(tile);
    const before = columns(tile, [supports, viaducts], true);
    const after = columns(tile, [walk, supports, viaducts], false);
    for (const row of rows) {
      const deck = tile.decks.find(b => (b.deck ?? b.strip ?? b.foot).id === row.id && b.strip?.from === row.fromM);
      if (!deck) throw Error(id + '에 전투 칸이 없습니다. ' + row.id);
      const none = { columns: 0, blockingColumns: 0 };
      Object.assign(row.before, before.get(deck) ?? none);
      Object.assign(row.after, after.get(deck) ?? none);
      row.after.parts = deck.spans.length;
      row.after.stairs = deck.spans.reduce((n, b) => n + b.halves.filter(half => half.stairs).length, 0);
      row.after.blocksLowDeck = deck.spans.some(b => b.contacts?.length > 0);
      row.after.breakable = deck.spans.some(b => !b.lasting);
    }
    field.closeDecks(tile);
    for (const group of [supports, viaducts]) group.traverse(child => child.geometry?.dispose());
  };
}
