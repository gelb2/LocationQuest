// 정본: [서울 조각 검사](../../design/TERRAIN-DATA-CANON.md#서울-조각-검사)
// 전투를 멈추고 카메라만 옮긴 사진에서는 주행 안내가 촬영 지점을 나타내지 않는다.
import assert from 'node:assert/strict';
import { dongGrid } from '../../game-map/src/battle/navigation-dongs.js';

export function eachDongCell(data, size, visit) {
  const [left, top, width, height] = data.box, cells = Buffer.from(data.cells, 'base64');
  assert.equal(cells.length, width * height * 2);
  for (let i = 0; i < width * height; i++) {
    const id = cells.readUInt16LE(i * 2);
    if (!id) continue;
    const east = (left + i % width + .5) * data.pitch;
    const south = (top + Math.floor(i / width) + .5) * data.pitch;
    visit(Math.floor(east / size) + '_' + Math.floor(south / size), id);
  }
}

export function shotLocations(data, size) {
  const grid = dongGrid(data, [0, 0]), cells = new Map();
  assert.ok(grid);
  eachDongCell(data, size, (key, id) => {
    const names = cells.get(key) ?? new Set();
    names.add(grid.name(id));
    cells.set(key, names);
  });
  return key => {
    const [column, row] = key.split('_').map(Number);
    const center = grid.name(grid.at((column + .5) * size, (row + .5) * size));
    return { center, dongs: [...(cells.get(key) ?? [])].sort() };
  };
}

// 화면 중앙이 조각 중심 높이의 평면과 만나는 곳. 플레이어와 다른 조각을 볼 수 있다.
export function checkAim(key, sample) {
  const { frameKey, distance } = sample;
  assert.equal(frameKey, key, '카메라가 다른 조각을 가리킴');
  assert.ok(Number.isFinite(distance) && distance >= 0 && distance < 1, '조각 중앙에서 시선이 1m 이상 빗나감');
}
