import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { dongGrid, dongTracker, nextDong } from './battle/navigation-dongs.js';
import { fitMap, mapItinerary } from './battle/navigation-map-places.js';
import { locationLabel } from './battle/navigation-label.js';
import { mapNames } from './battle/navigation-maps/names.js';
import { tileFrame } from './mapped/tile-index.js';

const read = path => readFileSync(new URL(path, import.meta.url));

test('서울 법정동과 광주 건물 지번의 여섯 위치를 같은 격자에서 읽는다', () => {
  for (const [path, region, stops] of [
    ['cities/seoul/', 'jung', [
      [126.991, 37.5663, '을지로3가'], [126.9243, 37.5595, '동교동'], [126.9297, 37.4842, '신림동'],
      [126.9245, 37.526, '여의도동'], [127.0866, 37.5133, '잠실동'],
    ]],
    ['', 'gyeongan', [[127.2578, 37.4175, '송정동']]],
  ]) {
    const base = '../public/' + path, zip = read(base + 'navigation/dongs.json.gz');
    assert.ok(zip.length < 200_000);
    const index = JSON.parse(read(base + 'tiles/index.json')), frame = tileFrame(index, region);
    const [east, north] = index.regions[region], raw = JSON.parse(gunzipSync(zip));
    const map = dongGrid(raw, [index.grid.west - east, north - index.grid.north]);
    for (const [lon, lat, name] of stops) assert.equal(map.name(map.at(...frame.point(lon, lat))), name);
    assert.ok(map.labels.every((label, i, all) => !i || all[i - 1].span >= label.span));
  }
});

test('동 경계에서 40m를 넘기기 전에는 이름을 유지하고 반 초마다 확인한다', () => {
  const values = new Uint16Array(12).map((_, i) => i % 4 < 2 ? 1 : 2);
  const map = dongGrid({
    schemaVersion: 1, pitch: 50, box: [0, 0, 4, 3],
    cells: Buffer.from(values.buffer).toString('base64'), names: ['', '가동', '나동'], labels: [],
    borders: { 1: [[0, 0, 105, 0, 0, 150, -105, 0, 0, -150]], 2: [[105, 0, 95, 0, 0, 150, -95, 0, 0, -150]] },
  }, [0, 0]);
  const current = dongTracker(map);
  assert.equal(map.at(103, 75), 1);
  assert.equal(current(85, 75, 0), 1);
  assert.equal(current(152, 75, 499), 1);
  assert.equal(current(144, 75, 500), 1);
  assert.equal(current(145, 75, 1000), 1);
  assert.equal(current(146, 75, 1500), 2);
  assert.equal(current(101, 75, 2000), 2);
  assert.equal(current(106, 75, 2500), 2);
  assert.equal(current(64, 75, 3000), 1);
});

test('다른 법정동으로 계산된 경로가 있을 때만 다음 동 이름을 보인다', () => {
  assert.equal(nextDong(1, 3, true), 3);
  assert.equal(nextDong(1, 1, true), 0);
  assert.equal(nextDong(1, 3, false), 0);
  assert.equal(nextDong(1, 0, true), 0);
});

test('큰 지도의 이름이 겹치면 넓은 동과 탱크 옆의 이름을 남긴다', () => {
  const shown = [], names = mapNames({
    measureText(name) { return { width: name.length * 12 }; },
    fillText(name) { shown.push(name); }, strokeText() {},
  }), view = { x: 0, z: 0, scale: .5, width: 200, height: 200, zoom: 2 };
  const look = (tankX, tankY) => { shown.length = 0; names.lay(view, [], 0, tankX, tankY, 44); names.draw(); names.tank(); return shown; };
  names.words.setDongs([{ id: 1, name: '가동', x: 90, z: 75, span: 100 }, { id: 2, name: '나동', x: 93, z: 75, span: 40 }]);
  assert.deepEqual(look(174, 174), ['가동']);
  // 전차 옆의 이름이 먼저 자리를 잡고, 그 자리에 걸리는 동 이름은 적지 않는다.
  names.words.setCurrent(1, '가동');
  assert.deepEqual(look(21, 37), ['가동']);
});

test('큰 지도는 세로 화면에도 탱크와 목적지를 담고 경유 순서로 거리를 적는다', () => {
  const pins = [{ at: [1800, -3500], name: '신림동' }, { at: [200, 840], name: '여의도동' }];
  const tank = { x: -900, z: 2400 }, width = 390, height = 740;
  const [fit, scale, x, z] = fitMap([-5000, -9000, 5000, 6000], [0, 0], width, height, tank, pins[0].at);
  assert.ok(scale > fit);
  for (const [a, b] of [[tank.x, tank.z], pins[0].at]) {
    assert.ok(Math.abs(a - x) * scale < width / 2);
    assert.ok(Math.abs(b - z) * scale < height / 2);
  }
  assert.equal(mapItinerary('동교동', pins, () => '', 14230), '동교동 → 여의도동 → 신림동 14.2km');
});

test('첫 경유지에 서 있으면 그 이름을 갈 곳 줄에 한 번만 적는다', () => {
  const stops = [{ at: [0, 0], id: 'euljiro', name: '을지로3가' }, { at: [900, -700], id: 'anam', name: '안암' }, { at: [0, 9000], id: 'sillim', name: '신림동' }];
  assert.equal(mapItinerary('을지로3가', stops, () => '', 76200, true), '을지로3가 → 안암 → 신림동 76.2km');
  assert.equal(mapItinerary('명동', stops, () => '', 76200, true), '명동 → 을지로3가 → 안암 → 신림동 76.2km');
});

test('하단 줄은 정류장 스캔 중에 현재 장소만 표시하고 같은 이름을 화살표로 잇지 않는다', t => {
  const original = globalThis.matchMedia;
  globalThis.matchMedia = () => ({ matches: true });
  t.after(() => { if (original) globalThis.matchMedia = original; else delete globalThis.matchMedia; });
  const parts = new Map(['here', 'prior', 'next', 'goal', 'scan', 'range', 'final']
    .map(name => [name, { hidden: true, textContent: name === 'scan' ? '· 스캔 중' : '' }]));
  const show = locationLabel({ querySelector: selector => parts.get(selector.replace('.battle-', '')), style: { setProperty() {} } });
  const visible = ['here', 'scan', 'next', 'goal', 'range', 'final'].map(name => parts.get(name));
  const snapshot = () => [visible[0].textContent, visible[1].hidden, visible[2].hidden, ...visible.slice(3).map(node => node.textContent)];

  show('을지로3가', '을지로3가', 0, '신림동', true);
  assert.deepEqual(snapshot(), ['을지로3가', false, true, '', '', '']);
  show('을지로3가', '삼청동', 24, '신림동');
  assert.deepEqual(snapshot(), ['을지로3가', true, false, '삼청동', '2.4km', '최종 신림동']);
  show('대흥동', '홍대·대흥', 0, '신림동', true);
  assert.deepEqual(snapshot(), ['홍대·대흥', false, true, '', '', '']);
  show('신림동', '신림동', 1);
  assert.deepEqual(snapshot(), ['신림동', true, true, '', '', '']);
});
