// 정본: [지도 그리기](../design/RENDERING-STRATEGY-CANON.md)
// npm run check:seoul-stream -- <주소> <검사 폴더> [조각 번호 ... | --all | --sites <receipt.json> [--after] | --roads <roads.json> [--after]] [--audible]
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { shotLocations, checkAim } from './cheat/tile-location.mjs';
import { roadIsFootpath } from '../game-map/src/mapped/road-roles.js';
import { launchGameChrome } from './cheat/chrome.mjs';
import { takeSlot } from '../game-map/tools/capture-slot.mjs';
import { skipOpening } from './skip-opening.mjs';

const [address, folder, ...options] = process.argv.slice(2);
const args = options.filter(option => option !== '--audible');
assert.ok(address && folder, '첫 화면 주소와 검사 결과를 남길 폴더를 지정하세요.');
const origin = new URL(address).origin;
const { tiles, grid } = JSON.parse(await readFile(new URL('../game-map/public/cities/seoul/tiles/index.json', import.meta.url)));
const singil = ['-19_5', '-19_6', '-20_6', '-20_7', '-19_7', '-18_6', '-18_5', '-18_4', '-19_4', '-20_5'];
const neighbours = ['-20_4', '-20_3', '-20_2', '-20_1', '-21_1', '-21_2', '-19_3'];
const byRow = (a, b) => {
  const [x, z] = a.split('_').map(Number), [xx, zz] = b.split('_').map(Number);
  return z - zz || (z % 2 ? xx - x : x - xx);
};
const roadCheck = args[0] === '--roads';
const receipt = (roadCheck || args[0] === '--sites') ? JSON.parse(await readFile(args[1])) : null;
const locate = receipt ? null : shotLocations(JSON.parse(gunzipSync(await readFile(
  new URL('../game-map/public/cities/seoul/navigation/dongs.json.gz', import.meta.url)))), grid.size);
const closeups = new Map();
for (const [key, tile] of Object.entries(receipt?.tiles ?? {})) {
  if (roadCheck) {
    if (tile.added) {
      const [dx, dz] = tile.focus;
      closeups.set(key, { key, dx, dz, distance: 95, road: true, added: tile.added });
    }
    continue;
  }
  const [column, row] = key.split('_').map(Number);
  for (const [id, evidence] of Object.entries(tile.buildings)) {
    const [east, north] = evidence.reference;
    const dx = east - (grid.west + grid.size * (column + .5)), dz = grid.north - grid.size * (row + .5) - north;
    const distance = Math.max(25, Math.min(100, 18 + 1.5 * evidence.heightSource[1]));
    closeups.set(key + '-' + id.replace(/[^a-zA-Z0-9_-]/g, '_'), { key, id, dx, dz, distance, evidence });
  }
}
const keys = receipt ? [...closeups.keys()] : args[0] === '--all' ? Object.keys(tiles).sort(byRow) : args.length ? args : [...singil, ...neighbours];
for (const id of keys) assert.ok(Object.hasOwn(tiles, closeups.get(id)?.key ?? id), '지도에 없는 조각 ' + id);
assert.equal(keys.length, new Set(keys).size, '같은 조각을 두 번 지정했습니다.');
await mkdir(folder, { recursive: true });
await takeSlot(console.log, { handleSignals: false });
const results = [], errors = [];
const report = { expected: keys.length, results, errors };
const browser = await launchGameChrome({ audible: options.includes('--audible'), report, args: ['--enable-gpu', '--ignore-gpu-blocklist'] });
const save = () => writeFile(join(folder, 'stream.json'), JSON.stringify(report, null, 1));
async function open(label) {
  const page = await browser.newPage({ viewport: { width: 960, height: 600 }, deviceScaleFactor: 1 });
  await page.addInitScript(skipOpening);
  const error = message => {
    if (errors.length < 100) errors.push([label, message.slice(0, 350)]);
  };
  page.on('pageerror', event => error(event.stack || event.message));
  page.on('console', m => {
    if (/GL_INVALID|buffer is not big|lost context|context lost|WebGL: INVALID|셰이더 링크 오류/i.test(m.text())) error(m.text());
  });
  page.on('response', response => {
    const { pathname, origin: host } = new URL(response.url());
    if (host === origin && response.status() >= 400 && /^\/(?:game-map|game-mode)\//.test(pathname)) error(response.status() + ' ' + pathname);
  });
  await page.addInitScript(() => {
    window.mapLosses = 0;
    addEventListener('webglcontextlost', e => { if (e.target.isConnected) window.mapLosses++; }, true);
  });
  return page;
}

async function entry() {
  const page = await open('첫 화면');
  try {
    await page.goto(origin + '/?debug&seed=1221', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => performance.getEntriesByName('서울 비행 시작').length);
    await page.locator('[data-entry=battle]').click();
    await page.locator('[data-go]').click();
    await page.waitForFunction(() => window.__battle?.field.clock > .05, null, { timeout: 90000 });
    const first = await page.evaluate(() => {
      const { world, view, field } = window.__battle;
      const id = world.frame.at(view.tank.x, view.tank.z), tile = field.tiles.get(id);
      return { id, x: view.tank.x, z: view.tank.z, visible: tile?.group.visible, state: tile?.state,
        planned: tile?.planned, arriving: tile?.arriving ?? 0, children: tile?.group.children.filter(o => o.visible).length };
    });
    await page.screenshot({ path: join(folder, 'start.jpg'), quality: 87 });
    assert.ok(first.visible && first.state === 'built' && first.planned, JSON.stringify(first));
    // 첫 화면에서 들어가면 시작 주소에는 battle이 없다. 카메라가 멈추지 않아도 이동하며 세부를 만들어야 한다.
    await page.waitForFunction(({ id, x, z }) => {
      const { view, field } = window.__battle, tile = field.tiles.get(id);
      return Math.hypot(view.tank.x - x, view.tank.z - z) > 24 && tile?.group.visible &&
        Object.keys(tile.made ?? {}).some(name => name.startsWith('piece ')) &&
        tile.group.children.filter(o => o.visible).length > 10;
    }, first, { timeout: 45000 });
    const after = await page.evaluate(id => {
      const { field } = window.__battle, tile = field.tiles.get(id);
      return { clock: field.clock, children: tile.group.children.filter(o => o.visible).length,
        losses: window.mapLosses, failures: field.stats.errors.slice(0, 5) };
    }, first.id);
    await page.screenshot({ path: join(folder, 'moving.jpg'), quality: 87 });
    await writeFile(join(folder, 'entry.json'), JSON.stringify({ first, after }));
    assert.equal(after.losses, 0);
    assert.deepEqual(after.failures, []);
    console.log('첫 화면에서 전투로 이동', first.id, first.children, after.children);
  } finally { await page.close(); }
}

// 같은 탭에서 건너가야 앞 조각이 해제할 때 다음 조각의 공유 버퍼가 사라지는 오류를 잡는다.
async function travel(ids) {
  const page = await open(ids[0]);
  try {
    const [lon, lat] = tiles[closeups.get(ids[0])?.key ?? ids[0]].center;
    await page.goto(origin + '/game-map/index.html?city=seoul&view=3d&region=yeongdeungpo&at=' + lat + ',' + lon +
      '&debug&seed=1221&light=day&battle=1', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__battle?.field.ready && document.querySelector('#overlay').hidden, null, { timeout: 90000 });
    if (receipt) {
      // 현장 대조 사진에서 조작 화면과 플레이어가 건물 중심을 가리지 않도록 한다.
      await page.evaluate(() => {
        const { tankRoot, renderer } = window.__battle;
        tankRoot.visible = false;
        renderer.domElement.dataset.survey = 'true';
      });
      await page.addStyleTag({ content: 'body * { visibility:hidden !important } canvas[data-survey] { visibility:visible !important }' });
    }
    for (const key of ids) {
      const start = Date.now();
      const focus = closeups.get(key);
      const sample = await page.evaluate(async ({ key, focus }) => {
        const b = window.__battle, [mx, mz] = b.world.frame.middle(key);
        const x = mx + (focus?.dx ?? 0), z = mz + (focus?.dz ?? 0);
        function aim() {
          const y = b.world.ground(x, z) || 0;
          b.target.set(x, y + (focus?.evidence ? focus.evidence.heightSource[1] * .4 : 0), z);
          if (focus) b.camera.position.set(x + focus.distance * .4, y + focus.distance * 1.4, z + focus.distance * .7);
          else b.camera.position.set(x + 93, y + 145, z + 155);
          b.camera.lookAt(b.target);
          b.camera.updateMatrixWorld();
          b.view.steady.copy(b.camera, false);
          b.view.tank.set(x, y, z);
          if (focus) {
            // 카메라는 현장을 향한다. 전투용 시야 확보 효과가 건물을 지우지 않도록 플레이어 기준점을 카메라 뒤로 보낸다.
            b.tankRoot.visible = false;
            b.view.tank.copy(b.camera.position).addScalar(2);
            b.target.copy(b.view.tank);
          }
        }
        b.hold(true);
        aim();
        let timer;
        try {
          await Promise.race([b.world.prepareBattle([x, z], () => {}),
            new Promise((_, reject) => { timer = setTimeout(() => reject(Error(key + ' 조각 준비 시간 초과')), 45000); })]);
        } finally { clearTimeout(timer); }
        aim();
        const began = performance.now();
        for (let frames = 0; frames < (focus ? 12 : 5);) {
          await new Promise(resolve => requestAnimationFrame(resolve));
          const tile = b.field.tiles.get(key);
          if (tile?.state === 'built' && tile.planned && !tile.arriving && tile.group.visible) frames++;
          else frames = 0;
          if (performance.now() - began > 10000) throw Error(key + ' 그리기 실패');
        }
        const tile = b.field.tiles.get(key), { structures, street, mobility, vegetation } = tile.data;
        const facade = structures.buildings.filter(row => row.settings?.facade).length;
        const kept = structures.buildings.filter(row => tile.entries[row.sourceId]?.keep).length;
        const uncovered = structures.buildings.filter(row => !row.settings?.facade && !tile.entries[row.sourceId]?.keep).length;
        const drawn = { wall: 0, detail: 0, roadMeshes: 0, tree: 0 };
        tile.group.traverseVisible(object => {
          if (!object.isMesh) return;
          const name = object.name || object.material?.name || '';
          const kind = /^(?:Facade |Parts wall )/.test(name) ? 'wall'
            : /^(?:Street lamps|Shop |Street signs)/.test(name) ? 'detail'
            : /tree/i.test(name) ? 'tree' : /road|lane|kerb/i.test(name) ? 'roadMeshes' : null;
          if (kind) drawn[kind] += object.count ?? 1;
        });
        // 차도·보도·자전거길은 지형 셰이더가 쓴 RGB 길 그림이다. 장면의 메시 이름만 세면 차도를 빠뜨린다.
        // 현재 조각의 전체 해상도 텍스처를 읽고 렌더러의 읽기 대상을 복원한다.
        const { textures } = tile.slot, gl = b.renderer.getContext();
        const texture = b.renderer.properties.get(textures.plan).__webglTexture;
        if (!texture) throw Error(key + ' 길 그림이 그래픽 메모리에 없음');
        const previous = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING), target = gl.createFramebuffer();
        const width = textures.streets, rgba = new Uint8Array(width * width * 4);
        try {
          gl.bindFramebuffer(gl.READ_FRAMEBUFFER, target);
          gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
          if (gl.checkFramebufferStatus(gl.READ_FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw Error(key + ' 길 그림 읽기 실패');
          gl.readPixels(0, 0, width, width, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
        } finally {
          gl.bindFramebuffer(gl.READ_FRAMEBUFFER, previous);
          gl.deleteFramebuffer(target);
        }
        const plan = { width, carriageway: 0, pavement: 0, cycleway: 0 };
        for (let i = 0; i < rgba.length; i += 4) {
          plan.carriageway += rgba[i];
          plan.pavement += rgba[i + 1];
          plan.cycleway += rgba[i + 2];
        }
        for (const field of ['carriageway', 'pavement', 'cycleway']) plan[field] = Math.round(plan[field] / 255);
        if (focus?.road) {
          plan.added = street.roadSurfaces.filter(r => r.id.startsWith('street_objects/ngii-fill/' + key + '/')).length;
          plan.anchor = [focus.dx, focus.dz];
        }
        const subject = focus?.id ? structures.buildings.filter(item => item.sourceId === focus.id)
          .map(item => ({ id: item.id, height: item.heightM, floors: item.floors, facade: item.settings?.facade?.preset, outline: item.ring.length })) : undefined;
        // 행선지 안내는 정차한 곳에 그대로 남는다. 실제 카메라의 시선으로 조각을 확인한다.
        let center;
        if (!focus) {
          const eye = b.camera.position, dir = b.camera.getWorldDirection(b.target.clone());
          const length = (b.target.y - eye.y) / dir.y;
          if (!(length > 0)) throw Error('카메라 앞에서 조각 중심 높이를 찾지 못함');
          const px = eye.x + dir.x * length, pz = eye.z + dir.z * length;
          center = { frameKey: b.world.frame.at(px, pz), distance: Math.hypot(px - mx, pz - mz) };
        }
        const openRoads = mobility.roads.filter(r => r.source === 'osm' && !r.recorded).map(r => r.role);
        return { subject, aim: center, camera: focus ? b.camera.position.toArray() : undefined, plan, buildings: structures.buildings.length, facade, kept, uncovered, roads: mobility.roads.length, openRoads,
          surfaces: street.roadSurfaces.filter(row => row.role === 'road_surface').length,
          trees: vegetation.trees.length, drawn, losses: window.mapLosses, failures: b.field.stats.errors.slice(0, 5) };
      }, { key: focus?.key ?? key, focus });
      const { openRoads } = sample;
      delete sample.openRoads;
      if (!focus) {
        checkAim(key, sample.aim);
        Object.assign(sample.aim, locate(key));
        sample.motorLines = openRoads.filter(role => !roadIsFootpath({ role })).length;
        sample.walkLines = openRoads.filter(role => roadIsFootpath({ role }) && role !== 'cycleway').length;
      }
      if (focus?.road) {
        assert.equal(sample.plan.added, args.includes('--after') ? focus.added : 0, key + ' 원본 추가 면 수 불일치');
      } else if (focus && args.includes('--after')) {
        if (!sample.subject.length || !sample.subject.every(item => item.facade && item.outline >= 3 &&
            item.height === Number(focus.evidence.heightSource[1].toFixed(2)) && item.floors === focus.evidence.floorsSource[1]))
          errors.push([key, '건물 원본과 게임에 표시한 값이 다름']);
      }
      const bytes = await page.screenshot({ path: join(folder, key + '.jpg'), quality: focus ? 96 : 87, timeout: 15000,
        ...(focus ? { clip: { x: 200, y: 20, width: 560, height: 560 } } : {}) });
      results.push({ key, ms: Date.now() - start, sha256: createHash('sha256').update(bytes).digest('hex'), ...sample });
      if (sample.losses || sample.failures.length) errors.push([key, '그래픽 컨텍스트 손실 또는 전투 예외']);
      if (sample.uncovered) errors.push([key, '외벽 설정과 보존 기록이 모두 없는 건물 ' + sample.uncovered + '개']);
      if ((sample.surfaces || sample.motorLines) && !sample.plan.carriageway) errors.push([key, '차도 면이나 중심선이 있으나 길 그림에 차도가 없음']);
      if (sample.walkLines && !sample.plan.pavement) errors.push([key, '보행로가 있으나 길 그림에 보행로가 없음']);
      if (sample.facade && !sample.drawn.wall) errors.push([key, '건물 설정이 있으나 외벽이 보이지 않음']);
      if (results.length % 10 === 0) {
        console.log('조각', results.length, '/', keys.length, key, '오류', errors.length);
        await save();
      }
    }
  } finally { await page.close(); }
}
try {
  if (!receipt) await entry();
  for (let start = 0; start < keys.length; start += 24) {
    const batch = keys.slice(start, start + 24);
    try { await travel(batch); }
    catch (error) {
      const pending = keys.slice(results.length, start + batch.length);
      errors.push([pending[0] ?? batch[0], error.message.slice(0, 350)]);
      if (pending.length) {
        results.push({ key: pending[0], failed: true });
        if (pending.length > 1) await travel(pending.slice(1));
      }
    }
    await save();
  }
  assert.deepEqual(results.map(row => row.key), keys);
  assert.deepEqual(errors, []);
  console.log(roadCheck ? '도로면 대조 화면 ' + results.length + '장' : receipt ? '서울 건물 ' + results.length + '곳을 촬영하고 검사했습니다.' : '서울 조각 ' + results.length + '개와 첫 화면 전환 검사를 통과했습니다.');
} finally {
  await browser.close();
  await save();
}
