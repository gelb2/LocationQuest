// 정본: [웹 구조](../../WEB-ARCHITECTURE-CANON.md)
// 칸을 다 채운 전투에서 건물 하나를 서른 번 바꾸고 자리와 그림의 수를 적는다: node verification/tile-world/swaps.mjs <desktop|phone> [tile-world.js]
const [device, path = 'game-map/src/world-real/tile-world.js'] = process.argv.slice(2);
if (device === 'phone') globalThis.matchMedia = () => ({ matches: true, addEventListener() {} });
const { at, battle, openWorld } = await import('./world.mjs');
const { pathToFileURL } = await import('node:url');

const map = await openWorld(pathToFileURL(path).href, { battle: true }), { world } = map;
const twice = new Set();
/** 전투가 달리는 동안의 한 장. 자리가 비면 지도가 다음 조각으로 채운다. */
async function frame(x) { const target = at(x, 6); map.look(target); await map.frame(target, { fighting: true }); await map.answerAll(); for (const name of map.twice()) twice.add(name); }
const now = () => { const { tiles, slots } = world.count(); return { open: tiles, slots, ...map.made }; };
map.house('4_6');
map.stream('4_6');
for (const x of [2, 3, 4]) for (const y of [5, 6, 7]) battle.held.add(x + '_' + y);
battle.route = ['5_6', '6_6', '7_6'];
for (let i = 0; i < 40; i++) await frame(3);
for (let i = 0; i <= 90; i++) await frame(3 + Math.min(4, i / 10));
const before = now();
let drawn = 0, first;
world.onDrawn((key, seq, use) => { if (use) drawn++; });
for (let turn = 1; turn <= 30; turn++) {
  world.redraw('집', { floors: turn }, turn);
  for (let i = 0; drawn < turn && i < 400; i++) await frame(7 + (i % 40) / 80);
  // 바꾼 뒤 빈 자리를 지도가 채울 시간을 준다.
  for (let i = 0; i < 12; i++) await frame(7 + turn / 10);
  first ??= now();
}
const last = now();
// 바꿀 조각 앞에 서서 사람과 거리 물건까지 짓게 한다.
for (let i = 0; i < 200; i++) await frame(4);
const people = map.people('4_6');
for (let turn = 31; turn <= 33; turn++) { world.redraw('집', { floors: turn }, turn); for (let i = 0; drawn < turn && i < 400; i++) await frame(4); for (let i = 0; i < 60; i++) await frame(4); }
await map.close({ note: false });
console.log(JSON.stringify({ before, first, last, drawn, people: [people, map.people('4_6')], twice: [...twice], closed: map.made, errors: [...new Set(map.take().filter(line => line.startsWith('오류')))] }));
