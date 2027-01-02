// 정본: [지도 전투](../../design/BATTLE-CANON.md)
// 잔해가 놓인 건물만 훑고 틀림없는 거절을 건너뛰는 자리 고르기가, 건물을 모두 훑던 것(ruin-lay-full.fixture.mjs)과 같은 잔해를 같은 차례로 놓고 거두는지 본다.
// 같은 씨앗의 두 세계에 같은 일을 시키고 일마다 견준다.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

const data = source => 'data:text/javascript,' + encodeURIComponent(source);
const stubs = new Map([
  ['/field/hook.js', data('export const field = { clock: 100 };')],
  ['/tank/hull.js', data('export const tankRoot = { position: { x: 0, y: 0, z: 0 } };')],
  ['./cut.js', data('export const roomFor = (...asked) => globalThis.roomFor(...asked);')],
]);
registerHooks({ resolve(id, context, next) {
  if ((context.parentURL ?? '').endsWith('/battle/ruin-lay.js')) for (const [end, url] of stubs) if (id.endsWith(end)) return { shortCircuit: true, url };
  return next(id, context);
} });
const { field } = await import(stubs.get('/field/hook.js')), { tankRoot } = await import(stubs.get('/tank/hull.js'));
const { laidRuins, ruinLayer, siteMost } = await import('./battle/ruin-lay.js');
const { fullRuinLayer } = await import('./ruin-lay-full.fixture.mjs');

const seeded = seed => () => (seed = seed * 48271 % 2147483647) / 2147483647;
const hash = text => [...text].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 100003, 7);

/** 조각 여섯의 세계. 자리는 정수라 거리가 같은 건물이 많다. `sites` 는 잔해 조각의 자리(채), `banked` 면 남은 벽을 전용 칸에 둔다. */
function world(full, { sites, banked, walls }) {
  const random = seeded(11), tiles = new Map(), log = { cleared: [], built: [], dust: [], walls: 0 };
  const book = [];
  let parts = 0, slots = 0, clears = 0;
  const sight = { x: 1, z: 0 };
  for (let t = 0; t < 6; t++) {
    const tile = { id: 't' + t, state: 'built', houses: [] };
    for (let i = 0; i < 80; i++) {
      const b = { id: `t${t}-${i}`, x: Math.round((random() - .5) * 40) * 20, z: Math.round((random() - .5) * 40) * 20, w: 10, d: 10, baseY: 0, state: 'intact', fellAt: -99, tile, rubbleMesh: null };
      tile.houses.push(b); book.push(b);
    }
    tiles.set(tile.id, tile);
  }
  const closed = new Map();
  const size = b => hash(b.id) % 5 === 0 ? 0 : 60 + hash(b.id) % 400, slotsFor = count => Math.ceil(count / 96);
  const laid = laidRuins();
  const rubble = {
    laid, wallSize: b => (log.walls++, size(b)),
    bank: banked ? { slotsFor, spare: () => walls - slots } : undefined,
    build(b) {
      laid.enter(b);
      const grp = b.floorState ??= { userData: { scraps: [], cuts: [] } }, { scraps, cuts } = grp.userData;
      const many = 40 + hash(b.id) % (siteMost - 40);
      for (let i = 0; i < many; i++) scraps.push(true);
      parts += many;
      for (let i = 0; i < (banked ? slotsFor(size(b)) : size(b) ? 1 : 0); i++) { cuts.push({ geometry: { userData: { room: 900 } } }); slots++; }
      log.built.push(b.id);
      return grp;
    },
    clear(b) {
      laid.leave(b);
      if (!b.rubbleMesh) return;
      const { scraps, cuts } = b.rubbleMesh.userData;
      parts -= scraps.filter(Boolean).length; slots -= cuts.length;
      scraps.length = cuts.length = 0;
      log.cleared.push(b.id); clears++;
    },
  };
  const sees = b => { const x = b.x - tankRoot.position.x, z = b.z - tankRoot.position.z, d = Math.hypot(x, z); return d < 600 && x * sight.x + z * sight.z > d * .5; };
  const regrow = b => { if (b.rubbleMesh || b.state !== 'ruined' || b.tile.state === 'gone') return; b.rubbleMesh = rubble.build(b); };
  const layer = full ? fullRuinLayer({ field, tankRoot, roomFor: (...asked) => globalThis.roomFor(...asked) }, rubble, regrow, sees) : ruinLayer(rubble, regrow, sees);
  /** 이 세계의 조각과 남은 자리를 전투의 자리에 걸고 일을 시킨다. */
  const run = work => {
    field.tiles = tiles;
    field.groundParts = { spare: () => sites * siteMost - parts };
    field.floorDust = (...at) => log.dust.push(at.join());
    globalThis.roomFor = (kind, count, open) => open ? walls - slots : Math.min(count, 900);
    return work();
  };
  return {
    layer, log, book, tiles, closed, sight, laid, run, rubble,
    house: id => book.find(b => b.id === id),
    erase(b, i) { const { scraps } = b.rubbleMesh.userData; if (scraps[i]) { scraps[i] = false; parts--; } },
    clears: () => clears,
    seen: () => ({
      laid: book.filter(b => b.rubbleMesh).map(b => `${b.id}:${b.laidSeq}`), dropped: book.filter(b => b.dropped).map(b => b.id),
      cleared: log.cleared.join(), built: log.built.join(), dust: log.dust.join(';'), waiting: layer.waiting(), parts, slots,
    }),
  };
}

const x = () => tankRoot.position.x, z = () => tankRoot.position.z;
const nearest = (w, want, many) => w.book.filter(want).sort((a, b) => Math.hypot(a.x - x(), a.z - z()) - Math.hypot(b.x - x(), b.z - z())).slice(0, many);

/** 한 세계에 하는 일들. 고르는 것은 밖의 난수이고 두 세계에 같은 값을 넘긴다. */
const acts = {
  collapse(w, many, skip) {
    for (const b of w.book.filter(b => b.state === 'intact' && w.tiles.get(b.tile.id) === b.tile).sort((a, b) => Math.hypot(a.x - x(), a.z - z()) - Math.hypot(b.x - x(), b.z - z())).slice(skip, skip + many)) {
      b.state = 'ruined'; b.fellAt = field.clock;
      b.rubbleMesh = w.layer.fell(b);
    }
  },
  close(w, id) {
    const tile = w.tiles.get(id);
    if (!tile) return;
    for (const b of tile.houses) if (b.state === 'ruined') { w.rubble.clear(b); b.rubbleMesh = null; b.tile = { id, state: 'gone' }; }
    w.closed.set(id, tile.houses); w.tiles.delete(id);
  },
  open(w, id) {
    const houses = w.closed.get(id);
    if (!houses) return;
    const tile = { id, state: 'built', houses };
    w.closed.delete(id); w.tiles.set(id, tile);
    for (const b of houses) { b.tile = tile; if (b.state === 'ruined') w.layer.open(b); }
    w.layer.lay(x(), z());
  },
  restore(w) {
    for (const b of w.book) { w.rubble.clear(b); Object.assign(b, { state: 'intact', rubbleMesh: null, fellAt: -99, dropped: false }); }
    w.layer.forget();
  },
  tend(w) { w.layer.tend(x(), z()); },
  tracks(w, pick) {
    const laid = w.book.filter(b => b.rubbleMesh);
    if (!laid.length) return;
    const b = laid[pick % laid.length];
    for (let i = 0; i < b.rubbleMesh.userData.scraps.length; i += 1 + pick % 2) w.erase(b, i);
  },
};

const variants = [
  ['데스크톱, 전용 벽 칸', { sites: 96, banked: true, walls: 448 }],
  ['터치, 전용 벽 칸', { sites: 24, banked: true, walls: 60 }],
  ['데스크톱, 절단 칸', { sites: 40, banked: false, walls: 30 }],
  ['터치, 절단 칸', { sites: 12, banked: false, walls: 200 }],
];

for (const [name, setting] of variants) for (const seed of [3, 41]) test(`${name}, 씨앗 ${seed}: 모두 훑을 때와 같은 잔해를 놓고 거둔다`, () => {
  field.clock = 100;
  Object.assign(tankRoot.position, { x: 0, z: 0 });
  const twins = [world(true, setting), world(false, setting)];
  const random = seeded(seed);
  let skips = 0, tends = 0;
  const both = (act, ...given) => {
    for (const w of twins) w.run(() => acts[act](w, ...given));
    assert.deepEqual(twins[1].seen(), twins[0].seen(), `${act} ${given}`);
    assert.deepEqual(twins[1].laid.list.map(b => b.id).sort(), twins[1].book.filter(b => b.rubbleMesh).map(b => b.id).sort(), `${act}: 목록은 잔해가 놓인 건물이다`);
  };
  const tend = () => {
    const { log } = twins[1], before = [log.walls, log.built.length, log.cleared.length];
    both('tend');
    tends++;
    // 자리를 찾다 거절되면 벽의 크기를 두 번 읽고, 건너뛰면 한 번만 읽는다.
    if (log.walls - before[0] === 1 && log.built.length === before[1] && log.cleared.length === before[2]) skips++;
  };
  for (let step = 0; step < 700; step++) {
    const roll = random(), pick = Math.floor(random() * 1000);
    field.clock += random() < .04 ? 5.1 : 1 / 20;
    if (roll < .04) both('collapse', [1, 12, 100][pick % 3], pick % 40);
    else if (roll < .1) both('collapse', 1, pick % 200);
    else if (roll < .13) both('close', 't' + pick % 6);
    else if (roll < .18) both('open', 't' + pick % 6);
    else if (roll < .185) both('restore');
    else if (roll < .25) for (const w of twins) Object.assign(w.sight, { x: Math.cos(pick), z: Math.sin(pick) });
    else if (roll < .45) { const far = [.1, 1.9, 2.1, 40][pick % 4], way = pick % 7; tankRoot.position.x += Math.cos(way) * far; tankRoot.position.z += Math.sin(way) * far; if (Math.hypot(x(), z()) > 500) Object.assign(tankRoot.position, { x: 0, z: 0 }); }
    else if (roll < .52) both('tracks', pick);
    for (let i = 0; i < 3; i++) tend();
  }
  assert.ok(twins[0].clears() > 20, `거둔 수 ${twins[0].clears()}`);
  assert.ok(skips > 0, `건너뛴 수 ${skips}/${tends}`);
});

test('선 채로: 막 무너진 건물은 그 자리에서 놓고, 거절된 건물은 자리가 난 다음 걸음에 놓는다', () => {
  field.clock = 100;
  Object.assign(tankRoot.position, { x: 0, z: 0 });
  const w = world(false, { sites: 3, banked: true, walls: 448 });
  w.run(() => {
    const row = nearest(w, () => true, 20), stood = [];
    // 자리가 모자랄 때까지 가까운 것부터 무너뜨린다. 막 무너진 것은 거두지 않으므로 마지막 한 채가 기다린다.
    let waits;
    for (const each of row) {
      each.state = 'ruined'; each.fellAt = field.clock;
      each.rubbleMesh = w.layer.fell(each);
      if (!each.rubbleMesh) { waits = each; break; }
      stood.push(each);
    }
    assert.ok(stood.length >= 2 && waits, `놓인 것 ${stood.length}`);
    for (let i = 0; i < 5; i++) w.layer.tend(0, 0);
    const walls = w.log.walls;
    w.layer.tend(0, 0);
    assert.equal(w.log.walls - walls, 1, '바뀐 것이 없으면 다시 찾지 않는다');
    for (const each of stood) for (let i = 0; i < each.rubbleMesh.userData.scraps.length; i++) w.erase(each, i);
    w.layer.tend(0, 0);
    assert.ok(waits.rubbleMesh, '자리가 난 걸음에 놓는다');
  });
});
