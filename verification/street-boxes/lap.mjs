// 정본: [새 그래픽을 넣는 조건](../../design/RENDERING-STRATEGY-CANON.md#새-그래픽을-넣는-조건)
// 작전 길의 자리마다 실제 서울 조각을 세우고 치트빌드의 한 바퀴(cheat/parts/route.js)를 달리며, 먼 상자가 자리를 넘는지와 종류마다의 드로우콜과 삼각형을 센다.
// 화면도 브라우저도 켜지 않는다. 자리마다 조각 하나에서 넷을 세운다.
//   node verification/street-boxes/lap.mjs [--places=을지로,강남,…] [--desktop] [--out=파일] [--save]   --desktop 은 1920×1080, 없으면 아이폰 전투(1440×663)이다.
//     --save 는 가장 많았던 수를 verification/street-boxes/busiest.json 에 적는다
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const value = (name, other) => process.argv.find(each => each.startsWith(`--${name}=`))?.slice(name.length + 3) ?? other;
/** 전투가 지나는 길. 을지로에서 한강을 건너 신림동까지와 강남이다. */
const stops = { 을지로: ['yongsan', 126.990997, 37.566344], 강남: ['seocho', 127.0365, 37.5007], 한강변: ['yeongdeungpo', 126.934, 37.5285], 한강대교: ['yongsan', 126.9585, 37.5165], 봉천: ['gwanak', 126.9425, 37.4925], 신림동: ['gwanak', 126.9297, 37.4842] };
const desktop = process.argv.includes('--desktop'), height = desktop ? 1080 : 663, wanted = value('places', Object.keys(stops).join(',')).split(',');

// 장면 관문이 거는 것(메시를 만든 자리)을 그대로 쓴다.
await import('../draw-rules/live.mjs');
const births = new WeakMap(), short = line => line.replace(/.*\/(game-(?:map|mode)\/src\/.*?:\d+):\d+\)?$/, '$1');
globalThis.__drawn = made => births.set(made, new Error().stack.split('\n').filter(line => /\/src\//.test(line)).slice(0, 4).map(short));
const [{ openMap }, { kindOf }, { makeShooter, trianglesOf }, { legs, lapSeconds, viewAt }, { PerspectiveCamera, Vector3 }] = await Promise.all([import('../leaks/open-map.mjs'), import('../draw-rules/judge.mjs'), import('../draw-rules/shots.mjs'), import('../../game-map/src/cheat/parts/route.js'), import('three')]);
const born = Object.assign(object => births.get(object), { source: () => undefined }), index = JSON.parse(readFileSync(new URL('../../game-map/public/cities/seoul/tiles/index.json', import.meta.url)));

/** 그 자리에서 300m 안에 걸치는 조각. 거리의 상자는 224m, 달리는 차는 392m 안에 선다. */
function around([, lon, lat]) {
  const near = Object.entries(index.tiles).map(([id, { center: [x, y] }]) => [id, Math.max(Math.abs(x - lon) * 88300, Math.abs(y - lat) * 111000)]).sort((a, b) => a[1] - b[1]);
  return near.filter(([, away]) => away < 480 + 300).map(([id]) => id);
}

/** 나무와 거리 소품. 한 장의 상한은 도심 45콜과 8만 개, 한강 35콜과 6만 개다. */
const props = new Set('parkPiece wallGuard wallFrame wallRail wallHood wallUnit wallPipe roofRoom roofPiece roofFan sign parkedCar crushedCar movingCar busStop lamp fallenLamp fence streetPiece sleeper wire tree felledTree'.split(' '));
const out = { places: {} }, fps = 30, turns = [.3, .3 + Math.PI];
for (const name of wanted) {
  const shooter = makeShooter(), [region, lon, lat] = stops[name], keep = around(stops[name]);
  const { world, stay, renderer, module } = await openMap({ keep, region, stand: shooter.stand, gl: shooter.gl, phone: !desktop });
  const [{ measurePixels }, { detailLayer, skywardLayer }, { unitLayer }] = await Promise.all(['world-real/thin-parts.js', 'world-real/detail-range/names.js', 'shared/unit-layers.js'].map(module));
  measurePixels(height);
  await stay(keep[0]);
  const [x, z] = world.frame.point(lon, lat), tank = new Vector3(), target = new Vector3(), camera = new PerspectiveCamera(44, (desktop ? 1920 : 1440) / height, .5, 9500), far = {}, moved = new Map();
  // 전투의 카메라와 같다(battle/scene.js).
  for (const each of [detailLayer, skywardLayer, unitLayer]) camera.layers.enable(each);
  world.scene.traverse(mesh => { if (mesh.name.startsWith('Impostor ') && mesh.isInstancedMesh && mesh.geometry.attributes.boxTaper) far[mesh.name.includes('movingCar') ? 'moving' : 'boxes'] = mesh; });
  const place = out.places[name] = { tiles: keep.length, phases: {}, boxes: { most: 0, kb: 0, sends: 0 }, moving: { most: 0, kb: 0, sends: 0 }, frames: 0 };
  let seconds = 1000, metres = 0;
  const settle = async frames => { for (let i = 0; i < frames; i++) { world.update(seconds += 1 / fps, camera, false, target, false, { steady: camera, tank }); world.grow(performance.now() + 30); if (i % 10 === 0) await new Promise(setImmediate); } };
  const aim = (t, base) => {
    const { dist, pitch, turn } = viewAt(t), yaw = base + turn, east = x + metres;
    tank.set(east, world.ground(east, z), z); target.set(east, tank.y + 2, z);
    camera.position.set(east + Math.sin(yaw) * Math.cos(pitch) * dist, target.y + Math.sin(pitch) * dist, z + Math.cos(yaw) * Math.cos(pitch) * dist);
    camera.lookAt(target); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
  };
  aim(0, turns[0]); await settle(60);
  for (let calm = 0, i = 0; calm < 40 && i < 6000; i++) { await settle(1); calm = world.growingTiles ? 0 : calm + 1; }
  // 전투를 열기 전의 준비와 같다. 거리마다의 모형을 미리 세운다.
  for (const base of turns) for (let frame = 0; frame < lapSeconds * fps; frame++) {
    const t = frame / fps;
    metres += 1.4 / fps; aim(t, base);
    for (const [key, mesh] of Object.entries(far)) moved.set(key, mesh.instanceMatrix.version);
    await settle(1);
    place.frames++;
    for (const [key, mesh] of Object.entries(far)) {
      const own = place[key];
      own.most = Math.max(own.most, mesh.count);
      if (mesh.instanceMatrix.version !== moved.get(key)) {
        own.sends++;
        const kb = [mesh.instanceMatrix, mesh.instanceColor, ...['lodDither', 'boxFinish', 'boxTaper', 'boxShade'].filter(each => mesh.geometry.attributes[each]).map(each => mesh.geometry.attributes[each])].reduce((sum, { array, updateRanges }) => sum + updateRanges.reduce((n, { count }) => n + count, 0) * array.BYTES_PER_ELEMENT, 0) / 1024;
        own.kb = Math.max(own.kb, kb);
      }
    }
    if (frame % 15 !== 7) continue;
    world.scene.updateMatrixWorld();
    const rows = place.phases[viewAt(t).name] ??= { shots: 0, calls: 0, triangles: 0, mostCalls: 0, mostTriangles: 0, kinds: {} };
    rows.shots++;
    const seen = {};
    let calls = 0, triangles = 0;
    for (const draw of shooter.shoot(renderer, world.scene, camera)) {
      const kind = kindOf(draw.object, born, draw.material)?.kind ?? 'other', row = rows.kinds[kind] ??= { calls: 0, triangles: 0, most: 0 };
      row.calls++; row.triangles += trianglesOf(draw); seen[kind] = (seen[kind] ?? 0) + trianglesOf(draw);
      if (props.has(kind)) { calls++; triangles += trianglesOf(draw); }
    }
    rows.calls += calls; rows.triangles += triangles; rows.mostCalls = Math.max(rows.mostCalls, calls); rows.mostTriangles = Math.max(rows.mostTriangles, triangles);
    for (const kind in seen) rows.kinds[kind].most = Math.max(rows.kinds[kind].most, seen[kind]);
  }
  for (const phase of Object.values(place.phases)) for (const row of [phase, ...Object.values(phase.kinds)]) {
    const { shots } = phase;
    row.calls = +(row.calls / shots).toFixed(2); row.triangles = Math.round(row.triangles / shots); }
  // 다시 잡은 적이 있으면 처음 찾은 메시가 장면에 없다.
  for (const [key, mesh] of Object.entries(far)) { let top = mesh; while (top.parent) top = top.parent; place[key].remade = top !== world.scene; place[key].missed = world[key]?.shelf?.missed ?? null; place[key].pages = world[key]?.shelf?.most ?? null; place[key].bytes = world[key]?.bytes() ?? null; }
  place.grown = { roofs: world.roofs.grown?.() ?? null, props: world.props.grown?.() ?? null };
  console.log(name, JSON.stringify({ ...place, phases: undefined }), Math.round(process.memoryUsage().rss / 1e6) + 'MB');
  world.dispose?.();
}
if (value('out')) writeFileSync(value('out'), JSON.stringify(out));
if (process.argv.includes('--save')) {
  const file = new URL('busiest.json', import.meta.url), known = existsSync(file) ? JSON.parse(readFileSync(file)) : {};
  const rows = known[desktop ? 'desktop' : 'phone'] ??= {}, tenth = value => Math.round(value * 10) / 10;
  for (const [name, { boxes, moving, grown, phases }] of Object.entries(out.places)) {
    const top = key => Math.max(...Object.values(phases).map(phase => phase[key]));
    rows[name] = { boxes: boxes.most, boxesKB: tenth(boxes.kb), moving: moving.most, movingKB: tenth(moving.kb), missed: (boxes.missed ?? 0) + (moving.missed ?? 0), remade: Boolean(boxes.remade || moving.remade), grown: (grown.roofs ?? 0) + (grown.props ?? 0), calls: top('mostCalls'), triangles: top('mostTriangles') };
  }
  writeFileSync(file, JSON.stringify(known, null, 2) + '\n');
}
process.exit(0);
