// 정본: [지도 전투](../../design/BATTLE-CANON.md)
// 같은 입력의 파괴 결과를 값으로 남긴다. golden.json 은 버퍼를 고정하기 전(a1007195) 코드의 값이고, 깨진 벽 단면은 보이지 않는 뒷면을 뺀 2026-12-23 값이다.
// 그 코드는 painted 24000 칸이 4개라 건물 한 채의 벽 일부를 자기끼리 덮었다. 값을 만들 때만 그 칸을 64개로 늘려 삼각형이 빠지지 않게 했다.
// 2026-12-23에 지도 묶음의 색을 4바이트로 담으면서 조각의 해시만 새로 적었다. 같은 날 조각의 색도 반정밀도 실수 넷으로 바꾸며 한 번 더 적었다. 두 번 모두 색을 뺀 해시와 나머지 값은 그 전과 같았다.
// 2026-12-23에 잔해에 콘크리트 뼈대를 넣으며 파괴 결과(battle)를 다시 적었다. 도형 칸의 수와 해시는 그 전과 같고 알갱이·먼지와 난수 값이 달라졌다. 옥상 물건의 치수를 맞출 때와 빈 지붕을 채울 때 떼어 낸 건물의 칸 수와 해시를 다시 적었다.
// 2026-12-23에 떼어 내지 않은 건물의 무너짐을 다음 프레임으로 미루고 맞은 프레임에 먼지를 내면서 파괴 결과를 다시 적었다. 잔해의 도형 해시와 칸 수는 그 전과 같다.
// 2026-12-25에 무너지는 층의 자세를 로딩에서 계산한 네 벌 가운데 하나로 바꾸며 파괴 결과를 다시 적었다. 난수를 전과 같은 수만큼 쓰게 해 견주면 무너지는 도중의 도형과 먼지의 자리만 다르고 먼지·알갱이 수, 잔해의 도형, 난수 차례는 같았다.
// 2026-12-25에 네 벌의 기울기와 방향을 다르게 하고 좌우로 뒤집어 여덟 가지로 늘리며 파괴 결과를 한 번 더 적었다. 고르는 벌을 전과 같게 두고 견주면 무너지는 도중의 도형과 먼지의 자리만 달랐다. 잔해의 도형은 어느 쪽이든 같다.
// 같은 날 1층 건물의 옥상에서 계단실을 빼(50c030c61) 파괴 결과를 다시 적었다. 그 조건만 되돌리면 모든 값이 그 전과 같다.
// 같은 날 옥상 물건의 자리·크기·색을 건물에서 정하며(roof-plan.js) 떼어 낸 건물의 도형과 칸 수를 다시 적었다. 90곳 모두 먼지·알갱이와 난수 값은 그 전과 같다.
// 2026-12-30에 지도 묶음(GeometryBatch.rimValues)을 반정밀도 실수(Uint16Array)로 저장하고 cut.js 에서 풀어 읽게 하면서 도형 해시만 다시 적었다. 삼각형 수·먼지·알갱이·난수·단면 해시(sections)는 그 전과 같다.
import { createHash } from 'node:crypto';
import { battle, realBuildings, seedRandom } from './fixture.mjs';

const toward = (x, z) => ({ x, z, lengthSq: () => x * x + z * z });
const digest = (from, names = ['position', 'normal', 'uv', 'color', 'rim']) => {
  const hash = createHash('sha256'), first = from.first ?? 0;
  hash.update(String(from.count));
  for (const name of names) {
    const array = from[name];
    if (!array) continue;
    const width = name === 'uv' ? 2 : 3, part = array.subarray(first * width, (first + from.count) * width);
    hash.update(name);
    hash.update(new Uint8Array(part.buffer, part.byteOffset, part.byteLength));
  }
  return hash.digest('hex').slice(0, 16);
};

export async function scenario() {
  seedRandom();
  const g = await battle(), { field } = g, out = {};
  const mark = name => { const { used, hash } = g.shapes(), effects = g.effects(); out[name] = [used, hash.slice(0, 16), effects.puffs, effects.grains, effects.hash.slice(0, 16), Math.random()]; };
  const hit = b => ({ x: b.x, y: b.baseY + 2, z: b.z });
  const pick = (tile, count) => [...realBuildings(tile)].sort((a, b) => b.heightM - a.heightM).slice(0, count);
  const sets = { low: realBuildings('10_10').slice(0, 10), tall: pick('10_20', 8), mid: realBuildings('11_17').slice(20, 30) };

  for (const [name, buildings] of Object.entries(sets)) {
    const tile = g.open(name, buildings);
    for (const [i, b] of [...tile.houses].entries()) {
      seedRandom(100 + i);
      field.beforeCollapse(b, toward(Math.cos(i), Math.sin(i)), hit(b));
      mark(name + i + ' 무너지기 시작');
      g.step(40);
      mark(name + i + ' 무너지는 중');
      g.step(700);
      mark(name + i + ' 잔해');
      field.restoreBuildings();
    }
    field.closeBuildings(tile);
    field.tiles.delete(name);
  }

  // 밀기만 한 건물(떼어 낸 상태), 함께 무너지는 여러 채, 조각을 닫았다 다시 연 잔해, 잔해 밟기.
  seedRandom(7);
  const tile = g.open('mix', sets.low), [a, b, c] = tile.houses;
  a.push = [1, 0];
  field.part(a);
  field.chip(a, hit(a), { x: 1, z: 0 }, 30);
  g.step(20);
  mark('떼어 냄');
  for (const each of [b, c]) field.beforeCollapse(each, toward(0, 1), hit(each));
  g.step(800);
  mark('함께 무너짐');
  b.cleared = new Set([Math.floor(b.ring[0][0] / 2) * 65536 + Math.floor(b.ring[0][1] / 2)]);
  field.closeBuildings(tile);
  field.tiles.delete('mix');
  mark('닫음');
  const again = g.open('mix', sets.low);
  g.step(20);
  mark('다시 엶');
  for (const each of again.houses.slice(1, 3)) {
    Object.assign(g.tank.position, { x: each.ring[0][0], z: each.ring[0][1] });
    g.late.steeringPolicy.vL = g.late.steeringPolicy.vR = 2;
    g.step(60);
    mark('밟기 ' + each.id);
  }
  const overflow = g.cut.cutCounts().reduce((n, bin) => n + bin.overflow, 0);
  return { out, overflow, game: g };
}

/** 절단·단면 함수의 결과. 실제 건물 윤곽을 쓴다. */
export async function sections() {
  const { tornEdge, brokenFloor, underside } = await import('../../game-map/src/battle/torn.js');
  const { clip, soup } = await import('../../game-map/src/battle/cut.js');
  const T = await import('three'), out = {};
  for (const [i, item] of realBuildings('10_20').slice(0, 24).entries()) {
    const [x, z] = item.ring[0], local = { ring: item.ring.map(([u, v]) => [u - x, v - z]), holes: item.holes.map(hole => hole.map(([u, v]) => [u - x, v - z])) };
    let state = 1000 + i;
    const random = () => (state = state * 16807 % 2147483647) / 2147483647;
    const side = i % 2 ? (u, v) => u + v >= 0 : undefined;
    out['단면 위 ' + i] = digest(tornEdge(local, 4, 1, [.3, .2, .1], random, 3, side));
    out['단면 아래 ' + i] = digest(tornEdge(local, 8, -1, [.3, .2, .1], random, 3.2, side));
    const box = new T.BoxGeometry(12, 9, 7, 3, 3, 3).rotateY(i).translate(i % 5, 4, 0), mesh = new T.Mesh(box);
    const planes = [[0, 1, 0, 2.5], [0, -1, 0, -6], [Math.cos(i), 0, Math.sin(i), .3]];
    const part = clip(soup(mesh, [1, 0, -2]), planes);
    out['절단 ' + i] = digest(part);
    const floor = brokenFloor(part, random);
    out['바닥판 ' + i] = digest(floor);
    out['밑면 ' + i] = digest(underside(floor));
  }
  return out;
}
