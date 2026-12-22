// 정본: [지도 전투](../../design/BATTLE-CANON.md)
// 절단 칸이 모자라 거둔 칸이 그때 화면에 있던 것인지 센다. 실행: node verification/cut-alloc/overwrite.mjs [조각] [채] [초]
// 전차는 조각 안 건물의 가운데에 두고, 카메라는 뒤 30m·위 18m 에서 북쪽을 본다. 가까운 건물부터 고르게 나눠 무너뜨린다.
import { battle, realBuildings, seedRandom } from './fixture.mjs';

const [tileId = '12_16', many = '126', span = '32'] = process.argv.slice(2);
const { ReusePool } = await import('../../game-mode/src/reuse-pool.js');
seedRandom();
const g = await battle(), { field, T } = g;
g.quiet();
field.puff = field.grain = field.crack = () => {};

const houses = realBuildings(tileId);
const centre = houses.reduce((s, b) => [s[0] + b.ring[0][0] / houses.length, s[1] + b.ring[0][1] / houses.length], [0, 0]);
Object.assign(g.tank.position, { x: centre[0], z: centre[1] });
const camera = new T.PerspectiveCamera(55, 16 / 9, .5, 3000);
camera.position.set(centre[0], 18, centre[1] + 30);
camera.lookAt(centre[0], 6, centre[1] - 60);
camera.updateMatrixWorld();
field.ruinView(camera);
const sight = new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));

const sphere = new T.Sphere(), seen = [];
/** 거두기 직전의 칸. */
function look(slot) {
  const { mesh, carrier } = slot;
  let shown = mesh.visible;
  for (let at = carrier; at; at = at.parent) shown &&= at.visible;
  sphere.copy(mesh.geometry.boundingSphere);
  if (carrier) { carrier.updateWorldMatrix(true, false); sphere.applyMatrix4(carrier.matrixWorld); } else sphere.center.add(mesh.position);
  return { kind: slot.bin.kind, room: slot.bin.room, rubble: !carrier, shown, inView: sight.intersectsSphere(sphere), far: Math.hypot(sphere.center.x - centre[0], sphere.center.z - centre[1]), age: field.clock - slot.taken };
}
// 거둘 때 풀은 retire 를 먼저 부른다. 절단 칸 풀마다 한 번 감싼다.
const watched = new Set(), dequeue = ReusePool.prototype.dequeue;
ReusePool.prototype.dequeue = function () {
  if (this.items[0]?.bin && !watched.has(this)) {
    watched.add(this);
    const retire = this.retire;
    this.retire = slot => { seen.push(look(slot)); retire(slot); };
  }
  const item = dequeue.call(this);
  if (item?.bin) item.taken = field.clock;
  return item;
};

const tile = g.open(tileId, houses);
const order = [...tile.houses].sort((a, b) => Math.hypot(a.x - centre[0], a.z - centre[1]) - Math.hypot(b.x - centre[0], b.z - centre[1])).slice(0, +many);
const frames = +span * 60;
let next = 0;
for (let f = 0; f < frames; f++) {
  while (next < order.length && next * frames / order.length <= f) {
    const b = order[next++];
    if (b.state === 'intact') field.beforeCollapse(b, { x: 0, z: -1, lengthSq: () => 1 }, { x: b.x, y: 2, z: b.z });
  }
  g.step(1);
  if (field.tick % 30 === 0) field.trim();
}
const stats = list => {
  const ages = list.map(v => v.age).sort((a, b) => a - b);
  return list.length ? `${list.length}회, 나이 중앙 ${ages[ages.length >> 1].toFixed(1)}초 (${ages[0].toFixed(1)}~${ages.at(-1).toFixed(1)})` : '0회';
};
const visible = seen.filter(v => v.shown && v.inView);
console.log('조각', tileId, '건물', order.length, '채', span, '초');
console.log('거둔 칸', stats(seen));
console.log('화면에 보이던 것', stats(visible));
console.log('  그중 땅에 멈춘 잔해 벽', stats(visible.filter(v => v.rubble)));
{ const k = {}; for (const v of visible) k[v.kind + ' ' + v.room] = (k[v.kind + ' ' + v.room] ?? 0) + 1; console.log('  보이던 것의 칸', JSON.stringify(k)); }
console.log('  그중 건물에 붙은 벽·층', stats(visible.filter(v => !v.rubble)));
console.log('화면 밖', stats(seen.filter(v => v.shown && !v.inView)));
console.log('이미 숨긴 것', stats(seen.filter(v => !v.shown)));
const by = {};
for (const v of seen) by[v.kind + ' ' + v.room] = (by[v.kind + ' ' + v.room] ?? 0) + 1;
console.log('칸 종류', by);
if (g.cut.cutEvictions) console.log('거둔 순위별', g.cut.cutEvictions());
console.log('칸 합계', g.cut.cutCounts().reduce((n, c) => ({ size: n.size + c.size, overflow: n.overflow + c.overflow }), { size: 0, overflow: 0 }));
