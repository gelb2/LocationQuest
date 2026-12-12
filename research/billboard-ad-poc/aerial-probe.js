// 정본: [하늘 광고와 서울 광고 메쉬 기록](../../records/BILLBOARD-ADS-AERIAL-20261212.md#측정)
// 실제 지도(?measure=1)에 광고 비행선·배너 견인 비행기·옥상 전광판을 띄우는 시험 코드. 운영 코드는 고치지 않는다.
// map-probe.js의 광고판 묶음과 깊이 비교 시야 판정을 그대로 쓴다.
import * as probe from './map-probe.js';

const { ads, sample, math: M } = probe;
const scene = window.__scene;
const vehicles = new sample.Group();
vehicles.name = 'Aerial probe';
scene.add(vehicles);

// 매체 규격(m). 비행선은 Zeppelin NT 07(75 × 19.5 × 17.4m), 배너는 30×90피트(9.1×27.4m) 실물 비율.
export const spec = {
  blimp: { length: 75, height: 17.4, width: 19.5, panel: [40, 10], texel: [1024, 256], speed: 12, range: 120 },
  plane: { length: 7.6, span: 11, banner: [27.4, 9.1], texel: [768, 256], tow: 45, speed: 22, range: 120 },
  // 정상 둘레 숲 위로 보이게 기둥 14m 위에 판을 세운다(고속도로 옆 기둥형 광고판 형식).
  screen: { panel: [12, 6.75], texel: [640, 360], pole: 14 },
};
// 화면 위쪽 띠(NDC y) 가운데 건물·산에 덜 가리는 띠를 띄우기 전에 고른다. 지도 목표와 표시를 가리지 않는다.
const bands = [.78, .66, .55], enter = 1.6, clearNeed = .8;
const limits = { screen: .015, inside: .5, angle: 55, staticMs: 1000, movingMs: 2000 };

let camera;
const cameras = new Set();
const hook = scene.onBeforeRender;
scene.onBeforeRender = (r, s, cam, rt) => { cameras.add(cam); hook?.(r, s, cam, rt); };
function currentCamera() {
  const view = window.__view(), at = new M.Vector3(...view.position);
  for (const cam of cameras) if (cam.position.distanceTo(at) < .01) camera = cam;
  cameras.clear();
  return camera;
}

function bufferGeometry(source) {
  const geometry = new sample.Geometry();
  for (const name of ['position', 'normal', 'uv']) {
    const attribute = source.attributes[name];
    if (attribute) geometry.setAttribute(name, new sample.Attribute(attribute.array.slice(), attribute.itemSize));
  }
  if (source.index) geometry.setIndex(Array.from(source.index.array));
  geometry.computeBoundingSphere();
  source.dispose();
  return geometry;
}
const triangles = geometry => (geometry.index ? geometry.index.count : geometry.attributes.position.count) / 3;

function canvasTexture([width, height], paint) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d'), width, height);
  const map = new sample.Texture(canvas);
  map.colorSpace = 'srgb';
  map.generateMipmaps = false;
  map.minFilter = 1006;
  return map;
}
const creative = (label, ground, ink) => (ctx, w, h) => {
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = ink;
  ctx.font = `800 ${Math.round(h * .5)}px "Apple SD Gothic Neo", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, w / 2, h * .54, w * .9);
};
const material = (options) => new sample.Material({ roughness: .7, ...options });

/** 광고 판 하나. 판정 묶음(ads)에 넣고 크기·움직임을 적는다. */
function panel([width, height], map, moving) {
  const g = new M.PlaneGeometry(width, height);
  const mesh = new sample.Mesh(bufferGeometry(g), material({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: .25 }));
  mesh.name = 'Ad probe';
  mesh.matrixAutoUpdate = false;
  mesh.matrixWorldAutoUpdate = false;
  mesh.userData.size = [width, height];
  mesh.userData.moving = moving;
  ads.add(mesh);
  return mesh;
}

/** 광고 비행선: 타원체 외피(24×12), 꼬리날개 넷, 곤돌라. 외피 양옆에 40×10m 광고 판. */
function blimp() {
  const { length, height, width } = spec.blimp, group = new sample.Group(), parts = [];
  const hull = new M.SphereGeometry(1, 24, 12).rotateZ(Math.PI / 2).scale(length / 2, height / 2, width / 2);
  parts.push(new sample.Mesh(bufferGeometry(hull), material({ color: '#c9ccd0' })));
  // 꼬리날개: 수평 둘, 수직 둘.
  const tail = -length / 2 + 7;
  for (const side of [1, -1]) {
    parts.push(new sample.Mesh(bufferGeometry(new M.BoxGeometry(9, .4, 6).translate(tail, 0, side * (width / 2 + 1.5))), material({ color: '#9aa0a8' })));
    parts.push(new sample.Mesh(bufferGeometry(new M.BoxGeometry(9, 6, .4).translate(tail, side * (height / 2 + 1.5), 0)), material({ color: '#9aa0a8' })));
  }
  const gondola = new M.BoxGeometry(11, 2.6, 2.8).translate(4, -height / 2 - 1.2, 0);
  parts.push(new sample.Mesh(bufferGeometry(gondola), material({ color: '#6c737c' })));
  parts.forEach(part => group.add(part));
  const map = canvasTexture(spec.blimp.texel, creative('하늘 광고 시험', '#123b5c', '#f3c13a'));
  const sides = [1, -1].map(side => panel(spec.blimp.panel, map, true));
  const local = [1, -1].map(side => new M.Matrix4().makeTranslation(-2, 0, side * (width / 2 + .15)).multiply(new M.Matrix4().makeRotationY(side > 0 ? 0 : Math.PI)));
  return { kind: 'blimp', group, panels: sides, local, tris: parts.reduce((sum, part) => sum + triangles(part.geometry), 0) + sides.length * 2 };
}

/** 배너 견인 비행기: 동체·날개·꼬리 상자와 45m 뒤 27.4×9.1m 배너(앞뒤 두 장, 뒷장은 글자가 바로 읽히게 뒤집는다). */
function plane() {
  const { length, span, banner, tow } = spec.plane, group = new sample.Group(), parts = [];
  for (const [box, at, color] of [[[length, 1.2, 1.1], [0, 0, 0], '#e8e2d4'], [[1.6, .15, span], [.8, .4, 0], '#d24a3a'], [[1, .1, 3.6], [-length / 2 + .5, .3, 0], '#d24a3a'], [[.9, 1.4, .1], [-length / 2 + .5, .9, 0], '#d24a3a']]) {
    parts.push(new sample.Mesh(bufferGeometry(new M.BoxGeometry(...box).translate(...at)), material({ color })));
  }
  parts.push(new sample.Mesh(bufferGeometry(new M.CylinderGeometry(.03, .03, tow, 4).rotateZ(Math.PI / 2).translate(-length / 2 - tow / 2, 0, 0)), material({ color: '#333333' })));
  parts.forEach(part => group.add(part));
  const map = canvasTexture(spec.plane.texel, creative('배너 광고 시험', '#f7f2e6', '#b22a20'));
  const back = map.clone();
  back.repeat.set(-1, 1);
  back.offset.set(1, 0);
  back.needsUpdate = true;
  const sides = [panel(banner, map, true), panel(banner, back, true)];
  const x = -length / 2 - tow - banner[0] / 2;
  const local = [new M.Matrix4().makeTranslation(x, -banner[1] / 2, .05), new M.Matrix4().makeTranslation(x, -banner[1] / 2, -.05).multiply(new M.Matrix4().makeRotationY(Math.PI))];
  return { kind: 'plane', group, panels: sides, local, tris: parts.reduce((sum, part) => sum + triangles(part.geometry), 0) + sides.length * 2 };
}

/** 기둥형 전광판: 12×6.75m 판과 틀·기둥 둘. 위치는 Node가 타일 고도로 정한 후보 가운데 지도 깊이 판정으로 보이는 곳을 받는다. */
function screen([x, y, z], facing, index, pole = spec.screen.pole) {
  const [w, h] = spec.screen.panel, group = new sample.Group();
  const frame = new M.BoxGeometry(w + .6, h + .6, .5).translate(0, pole + h / 2, -.3);
  const legs = [-w / 3, w / 3].map(dx => new M.BoxGeometry(.4, pole, .4).translate(dx, pole / 2, -.3));
  for (const g of [frame, ...legs]) group.add(new sample.Mesh(bufferGeometry(g), material({ color: '#30353b' })));
  const map = canvasTexture(spec.screen.texel, creative('전광판 ' + (index + 1), '#0d1b2a', '#3ce1bb'));
  const face = panel(spec.screen.panel, map, false);
  const place = new M.Matrix4().makeTranslation(x, y, z).multiply(new M.Matrix4().makeRotationY(facing));
  group.matrixAutoUpdate = false;
  group.matrix.copy(place);
  vehicles.add(group);
  group.updateMatrixWorld(true);
  face.matrix.copy(place).multiply(new M.Matrix4().makeTranslation(0, pole + h / 2, .01));
  face.matrixWorld.copy(face.matrix);
  return { kind: 'screen', group, panels: [face], tris: 12 * 3 + 2 };
}

let flights = [], screens = [], running = false, log = [];
const heading = new M.Vector3(), up = new M.Vector3(0, 1, 0), quaternion = new M.Quaternion(), basis = new M.Matrix4();

/** 카메라 기준 길: 화면 위쪽 띠의 왼쪽 밖에서 오른쪽 밖까지, 카메라에서 `range`m 떨어진 직선. 매체의 옆면은 카메라를 본다. */
function route(cam, range, band) {
  const point = ndcX => {
    const near = new M.Vector3(ndcX, band, -1).unproject(cam), far = new M.Vector3(ndcX, band, 1).unproject(cam);
    return near.clone().add(far.sub(near).normalize().multiplyScalar(range));
  };
  return [point(-enter), point(enter)];
}

/** 띄우기 전 시야 검사: 띠마다 화면 세 곳(NDC x −0.35·0·0.35)에 같은 크기의 판을 잠깐 놓고 지도 깊이와 견준다.
 * 보인 몫 평균이 0.8 이상인 가장 높은 띠를 쓰고, 없으면 띄우지 않는다(광고 요청도 하지 않는다). */
async function clearBand(cam, kind) {
  const s = spec[kind], size = kind === 'blimp' ? s.panel : s.banner, checked = [];
  // 판정 한 번에 판 하나만 놓는다. 겹친 판은 나중에 그린 판이 앞 판의 픽셀을 덮어 보인 몫이 줄어든다.
  const measureOne = async mesh => {
    ads.add(mesh);
    const { results = [] } = await probe.viewOnce();
    const r = results[ads.children.indexOf(mesh)];
    ads.remove(mesh);
    mesh.geometry.dispose();
    mesh.material.dispose();
    return r?.creativeShare ?? 0;
  };
  for (const band of bands) {
    const shares = [];
    for (const x of [-.35, 0, .35]) {
      const near = new M.Vector3(x, band, -1).unproject(cam), far = new M.Vector3(x, band, 1).unproject(cam);
      const at = near.clone().add(far.sub(near).normalize().multiplyScalar(s.range));
      const mesh = new sample.Mesh(new sample.Geometry(), new sample.Material());
      mesh.matrixAutoUpdate = false;
      mesh.matrixWorldAutoUpdate = false;
      mesh.userData = { size, moving: true };
      mesh.matrix.lookAt(at, cam.position, up).setPosition(at);
      // lookAt은 -z가 대상을 보므로 판의 +z가 카메라를 보게 돌린다.
      mesh.matrix.multiply(new M.Matrix4().makeRotationY(Math.PI));
      mesh.matrixWorld.copy(mesh.matrix);
      shares.push(await measureOne(mesh));
    }
    const mean = shares.reduce((a, b) => a + b, 0) / shares.length;
    checked.push([band, +mean.toFixed(2), shares.map(v => +v.toFixed(2))]);
    if (mean >= clearNeed) return { band, checked };
  }
  return { band: null, checked };
}

let skipped = [];
async function launch(kind) {
  const cam = currentCamera();
  if (!cam?.isPerspectiveCamera) return null;
  const clear = await clearBand(cam, kind);
  if (clear.band === null) { skipped.push({ kind, checked: clear.checked }); return null; }
  const vehicle = kind === 'blimp' ? blimp() : plane(), s = spec[kind];
  const [from, to] = route(cam, s.range, clear.band);
  // 배너 견인기는 배너 가운데가 화면을 가로지르게 기체 길을 앞으로 민다.
  if (kind === 'plane') {
    const ahead = to.clone().sub(from).normalize().multiplyScalar(s.tow + s.length / 2 + s.banner[0] / 2);
    from.add(ahead);
    to.add(ahead);
  }
  vehicles.add(vehicle.group);
  const flight = { ...vehicle, from, to, length: from.distanceTo(to), speed: s.speed, started: performance.now(),
    pass: { band: clear.band, checked: clear.checked, polls: 0, onScreen: 0, passing: 0, run: 0, best: 0, impression: null } };
  flights.push(flight);
  return flight;
}

function place(flight, now) {
  const t = Math.min(1, (now - flight.started) / 1000 * flight.speed / flight.length);
  const at = flight.from.clone().lerp(flight.to, t);
  heading.copy(flight.to).sub(flight.from).normalize();
  // 기수(+x)는 진행 방향(화면 오른쪽), 옆면(+z)은 카메라 쪽: x × y = z.
  const across = new M.Vector3().crossVectors(heading, up).normalize(), lift = new M.Vector3().crossVectors(across, heading).normalize();
  basis.makeBasis(heading, lift, across);
  quaternion.setFromRotationMatrix(basis);
  const world = new M.Matrix4().compose(at, quaternion, new M.Vector3(1, 1, 1));
  flight.group.matrixAutoUpdate = false;
  flight.group.matrix.copy(world);
  flight.group.updateMatrixWorld(true);
  flight.panels.forEach((mesh, i) => { mesh.matrix.copy(world).multiply(flight.local[i]); mesh.matrixWorld.copy(mesh.matrix); });
  return t;
}

function remove(flight) {
  vehicles.remove(flight.group);
  flight.group.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
  for (const mesh of flight.panels) { ads.remove(mesh); mesh.geometry.dispose(); mesh.material.map?.dispose(); mesh.material.dispose(); }
}

/** 매체 하나씩 차례로 띄운다(한 번에 하나). 200ms마다 판정해 판마다 연속 충족 시간을 센다. */
export async function fly(kinds, { gap = 1500, durationMs = 60000 } = {}) {
  running = true;
  const started = performance.now();
  let queue = 0, current = null, waitUntil = 0, polling = false, launching = false;
  const passes = [];
  skipped = [];
  const loop = now => {
    if (!running) return;
    if (!current && !launching && now >= waitUntil) {
      launching = true;
      launch(kinds[queue++ % kinds.length]).then(flight => {
        launching = false;
        // 띄우지 못하면 10초 뒤에 다시 본다(시야 검사 비용을 줄인다).
        if (flight) current = flight; else waitUntil = performance.now() + 10000;
      });
    }
    if (current && place(current, now) >= 1) {
      passes.push({ kind: current.kind, ms: Math.round(now - current.started), ...current.pass });
      remove(current);
      flights = flights.filter(f => f !== current);
      current = null;
      waitUntil = now + gap;
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  const poll = setInterval(async () => {
    if (polling || !current) return;
    polling = true;
    const flight = current;
    const { results = [] } = await probe.viewOnce();
    polling = false;
    const faces = results.filter((r, i) => flight.panels.includes(ads.children[i]));
    const best = faces.sort((a, b) => b.screenShare - a.screenShare)[0];
    const p = flight.pass;
    p.polls++;
    if (best && best.projectedShare > 0) p.onScreen++;
    if (best?.passes) {
      p.passing++;
      p.run += 200;
      p.best = Math.max(p.best, p.run);
      if (p.run >= limits.movingMs && p.impression === null) p.impression = Math.round(performance.now() - flight.started);
    } else p.run = 0;
    p.last = best && { screen: +best.screenShare.toFixed(4), creative: +best.creativeShare.toFixed(2), angle: Math.round(best.angleDegrees) };
    // 판정 기록: [경과 ms, 화면 점유율 %, 보인 몫 %, 각도]
    (p.trace ??= []).push(best ? [Math.round(performance.now() - flight.started), +(best.screenShare * 100).toFixed(2), Math.round(best.creativeShare * 100), Math.round(best.angleDegrees)] : [Math.round(performance.now() - flight.started)]);
  }, 200);
  await new Promise(resolve => setTimeout(resolve, durationMs));
  running = false;
  clearInterval(poll);
  if (current) { remove(current); flights = flights.filter(f => f !== current); }
  return { durationMs: Math.round(performance.now() - started), passes, skipped };
}

/** 옥상 전광판을 놓는다. `sites`는 [x, y, z, 방향(라디안)] 목록. */
export function placeScreens(sites, pole = spec.screen.pole) {
  clearScreens();
  screens = sites.map(([x, y, z, facing], index) => screen([x, y, z], facing, index, pole));
  return { placed: screens.length, tris: screens.reduce((sum, s) => sum + s.tris, 0) };
}
export function clearScreens() {
  for (const s of screens) {
    vehicles.remove(s.group);
    s.group.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
    for (const mesh of s.panels) { ads.remove(mesh); mesh.geometry.dispose(); mesh.material.map?.dispose(); mesh.material.dispose(); }
  }
  screens = [];
}

/** 전광판 후보 자리 가운데 지금 카메라에서 보이는 곳을 고른다. 한 곳씩 놓고 지도 깊이와 견준다.
 * `candidates`는 [x, y, z, 방향] 목록. 보인 몫 0.5 이상인 곳을 화면 점유율 순으로, 모자라면 투영 넓이 순으로 채워 `count`곳 돌려준다. */
export async function pickScreens(candidates, count, pole = spec.screen.pole) {
  const [w, h] = spec.screen.panel, scored = [];
  // 판정 한 번에 후보 하나만 놓는다(겹친 판은 서로 픽셀을 덮는다).
  for (const site of candidates) {
    const [x, y, z, facing] = site;
    const mesh = new sample.Mesh(new sample.Geometry(), new sample.Material());
    mesh.matrixAutoUpdate = false;
    mesh.matrixWorldAutoUpdate = false;
    mesh.userData = { size: [w, h] };
    mesh.matrix.makeTranslation(x, y, z).multiply(new M.Matrix4().makeRotationY(facing)).multiply(new M.Matrix4().makeTranslation(0, pole + h / 2, .01));
    mesh.matrixWorld.copy(mesh.matrix);
    ads.add(mesh);
    const { results = [] } = await probe.viewOnce();
    const r = results[ads.children.indexOf(mesh)];
    scored.push({ site, screen: r?.screenShare ?? 0, creative: r?.creativeShare ?? 0, angle: r?.angleDegrees ?? 180, projected: r?.projectedShare ?? 0 });
    ads.remove(mesh);
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
  // 보이는 곳이 모자라면 화면 안에 투영되는 곳(가려진 곳 포함)으로 채운다. 비용 측정용이며 노출 판정은 따로 기록한다.
  const visible = scored.filter(s => s.creative >= .5).sort((a, b) => b.screen - a.screen);
  const filler = scored.filter(s => s.creative < .5 && s.projected > 0).sort((a, b) => b.projected - a.projected);
  const chosen = [...visible, ...filler].slice(0, count);
  return { tested: scored.length, visible: scored.filter(s => s.creative >= .5).length, chosen,
    best: [...scored].sort((a, b) => b.creative - a.creative).slice(0, 5).map(s => [+(s.screen * 100).toFixed(2), Math.round(s.creative * 100), Math.round(s.angle), s.site.map(v => +v.toFixed(1))]) };
}

/** 한 번 만든 매체의 트리스(판정용 판 포함). */
export function budget() {
  const b = blimp(), p = plane(), result = { blimp: b.tris, plane: p.tris, screen: 12 * 3 + 2 };
  for (const v of [b, p]) remove(v);
  return result;
}
export const viewOnce = probe.viewOnce;
export const frames = probe.frames;
