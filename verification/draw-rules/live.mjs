// 정본: [장면 검사](../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 실제 서울 조각을 Node에 세워 일반모드(땅에서, 위에서)와 전투의 장을 찍고 조건표와 견준다. 기기의 등급은 모듈이 처음 읽을 때 정해지므로 휴대폰과 데스크톱은 프로세스를 따로 열고, 화면마다 두 벌로 더 나눈다.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { noteBoxes } from './box-notes.mjs';
import { noteCars } from './car-notes.mjs';
import { notePieces } from './piece-notes.mjs';

const cover = globalThis.__cover = { asked: 0, hid: 0, force: undefined }, births = new WeakMap(), sources = new WeakMap();
Error.stackTraceLimit = 30;
/** 메시가 만들어진 자리(부른 차례로 넷까지). 같은 자리는 목록 하나를 함께 쓴다. 잘라 낸 글은 스택 글을 통째로 붙들어 메모리를 먹으므로 새 글로 옮겨 둔다. */
const places = new Map();
globalThis.__drawn = made => {
  const own = new Error().stack.split('\n').filter(line => /\/src\//.test(line)).slice(0, 4).map(line => line.replace(/.*\/(game-(?:map|mode)\/src\/.*?:\d+):\d+\)?$/, '$1')), key = own.join('\n');
  if (!places.has(key)) { const kept = Buffer.from(key).toString(); places.set(kept, kept.split('\n').map(each => Buffer.from(each).toString())); }
  births.set(made, places.get(key));
};
/** three.js 의 메시가 만든 자리를 적게 하고, 가림을 묻는 함수의 답을 세거나 바꿀 수 있게 한다. */
registerHooks({ load(url, context, next) {
  const change = text => ({ shortCircuit: true, format: 'module', source: text });
  if (/three\/build\/three\.core\.js$/.test(url)) return change(readFileSync(new URL(url), 'utf8').replace(/this\.is(Mesh|Line|Points|Sprite) = true;/g, '$& globalThis.__drawn?.(this);').replace('this.isDataArrayTexture = true;', '$& globalThis.__layered?.(this);'));
  // 가림을 묻는 쪽은 가리개의 번호가 그대로면 앞 장의 답을 다시 쓴다. 답을 바꿀 때 번호도 바꾼다.
  if (/\/shared\/building-cover\.js$/.test(url)) return change(readFileSync(new URL(url), 'utf8').replace('export function coveredByBuildings(', 'function reallyCovered(')
    .replace('buildingCoverTurn = () => turn;', 'buildingCoverTurn = () => turn + ({ true: .5, false: .25 }[globalThis.__cover.force] ?? 0);')
    + '\nexport function coveredByBuildings(...given) { const it = globalThis.__cover, answer = reallyCovered(...given); it.asked++; if (answer) it.hid++; return it.force ?? answer; }\n');
  // 전투 묶음은 맡은 물체를 장면 나무에 넣지 않는다. 묶음이 나눠 쓰는 꼭짓점으로 원래 물체를 찾는다. 임포스터의 줄이 어느 묶음의 것인지는 piece-notes.mjs 가 적는다.
  if (/\/battle\/(batch|piece-stand)\.js$/.test(url)) return change(notePieces(url, path => readFileSync(path, 'utf8')).replace('if (mesh.isMesh) parts.push(', 'if (mesh.isMesh) globalThis.__gathered(mesh), parts.push('));
  // 끊긴 다리의 조각은 멀쩡한 다리와 같은 이름을 쓴다. 조각이 붙은 칸을 적어 두고 그 칸이 끊겼는지로 가린다.
  if (/\/battle\/cut\.js$/.test(url)) return change(readFileSync(new URL(url), 'utf8').replace('slot.owner = owner;', '$& globalThis.__owned(mesh, owner);'));
  // 절단 조각의 꼭짓점은 GPU에만 있다(cut-buffers.js). 셰이더를 돌려 볼 수 있게, 버퍼의 제자리에 올린 값을 따로 적어 둔다.
  if (/\/battle\/cut-buffers\.js$/.test(url)) return change([
    ['send(attribute, length, at = 0) {', '(attribute.sent ??= new attribute.bench.constructor(attribute.count * attribute.itemSize)).set(attribute.bench.subarray(0, length), at);'],
    ['place(attribute, bytes, from, size, at = 0) {', '(attribute.sent ??= new attribute.bench.constructor(attribute.count * attribute.itemSize)).set(new attribute.bench.constructor(bytes.slice(from, from + size).buffer), at);'],
    ['const attribute = new GLBufferAttribute(buffer, gl.UNSIGNED_SHORT, 1, array.BYTES_PER_ELEMENT, array.length);', 'attribute.sent = array;'],
  ].reduce((text, [from, to]) => { if (!text.includes(from)) throw new Error(`cut-buffers.js 에서 올린 값을 적을 곳을 찾지 못했습니다: ${from}`); return text.replace(from, '$& ' + to); }, readFileSync(new URL(url), 'utf8')));
  // 가까워야 그리는 작은 물건은 멀리서는 묶음이 비어 있다. 놓을 때 자리를 적어 두고 그 앞에 가서 본다.
  if (/\/world-real\/prop-batch\.js$/.test(url)) return change(readFileSync(new URL(url), 'utf8').replace('add(owner, offset, lists) {', "$& for (const kind in lists) globalThis.__placed(group, name + ' ' + kind, lists[kind].length / stride, i => { const at = i * stride, list = lists[kind]; return [list[at] + offset[0], list[at + 1], list[at + 2] + offset[1], list[at + 3]]; });"));
  if (/\/detail-range\/crowds\.js$/.test(url)) return change(readFileSync(new URL(url), 'utf8').replace('function join(mesh) {', '$& globalThis.__placed(mesh, mesh, mesh.count, i => [...mesh.instanceMatrix.array.subarray(i * 16 + 12, i * 16 + 15)]);'));
  // 새의 묶음은 화면에 드는 새만 적어, 새 앞에 서기 전에는 비어 있다. 첫 새가 나는 자리를 적어 두고 그 앞에 가서 본다.
  if (/\/world-real\/birds\.js$/.test(url)) return change(readFileSync(new URL(url), 'utf8').replace('each.matrix.copy(model.matrix);', '$& if (!index) globalThis.__flown(model.position);'));
  // 달리는 차의 묶음도 화면에 드는 차만 적는다. 차가 다니는 길의 가운데를 적어 두고 그 앞에 가서 지나는 차를 본다. 줄마다 어느 차인지는 car-notes.mjs 가 적는다.
  if (/\/world-real\/traffic\.js$/.test(url)) return change(noteCars(url, path => readFileSync(path, 'utf8')).replace('if (!cars.length) return {', "globalThis.__placed(group, 'Moving cars', cars.length, i => cars[i].route.points[cars[i].route.points.length >> 1].toArray()); $&"));
  if (/\/enemies\/wrecks\.js$/.test(url)) return change(readFileSync(new URL(url), 'utf8').replace('item.mesh = mesh;', '$& globalThis.__thrown(mesh);'));
  const boxed = noteBoxes(url, path => readFileSync(path, 'utf8'));
  if (boxed) return change(boxed);
  // 뒤늦게 부르는 모듈도 바로 읽는다. 스레드로 읽으면 오는 때가 그때그때 다르다.
  if (/\/game-(map|mode)\/src\/.*\.js$/.test(url)) { const text = readFileSync(new URL(url), 'utf8'); if (!text.includes('import.meta.glob(')) return change(text); }
  return next(url, context);
} });
globalThis.__gathered = mesh => sources.set(mesh.geometry.attributes.position, mesh);
const owners = new WeakMap(), thrown = new WeakSet();
const placed = [];
let flown;
globalThis.__flown = at => { flown = at; };
globalThis.__placed = (parent, what, count, at) => { if (count) placed.push({ parent, what, spots: [0, .25, .5, .75].map(share => at(Math.floor(count * share))) }); };
globalThis.__owned = (mesh, owner) => owners.set(mesh, owner);
globalThis.__thrown = mesh => thrown.add(mesh);
const boxLines = new WeakMap();
globalThis.__boxed = (mesh, lines) => boxLines.set(mesh, lines);

const [{ openMap, served }, { coverCounts, judge, judgeCover, kindOf, nameOf, sorted, unseen }, { makeShooter, uncullable }, { boundless }] = await Promise.all([import('../leaks/open-map.mjs'), import('./judge.mjs'), import('./shots.mjs'), import('./strays.mjs')]), [{ kindOfName, kinds }, { steady }] = await Promise.all([import('./scene.mjs'), import('./steady.mjs')]);
const [{ Matrix4, Vector3 }, { walk, stream }, { lap, sights }] = await Promise.all([import('three'), import('./explore.mjs'), import('./fight.mjs')]);
/** 읽은 지도 자료의 이름. */
export { served };
/** 이름이 아니라 게임의 상태로 정해지는 종류를 답하는 함수들: 부서진 적, 떨어진 포탑, 끊긴 상판. */
const states = [];
/** 적의 뿌리마다 게임이 단계를 고를 때 쓰는 길이(`size`, m)와, 지금 그 단계여도 되는 가장 가까운 거리(`metres`). fight.mjs 가 장마다 적는다. */
const lengths = new WeakMap();
const born = Object.assign(object => births.get(object), {
  whole: object => { for (let up = object; up; up = up.parent) if (lengths.has(up)) return { root: up, at: up.position.clone(), ...lengths.get(up) }; },
  boxes: object => boxLines.get(object), source: object => object.name === 'Battle batch' ? sources.get(object.geometry?.attributes.position) : undefined, state: object => { for (const ask of states) { const kind = ask(object); if (kind) return kind; } } });

/** 기기마다 지켜야 하는 초당 장 수(`rate`), 창의 크기, 실제로 그리는 그림의 크기. */
const devices = {
  phone: { label: '휴대폰', rate: 40, screen: { width: 844, height: 390, touch: true }, picture: [1440, 663] },
  desktop: { label: '데스크톱', rate: 60, screen: { width: 1920, height: 1080, touch: false }, picture: [1920, 1080] },
};
/** 들르는 조각: 철길과 침목, 전선, 고가, 공원이 있는 곳, 흥인지문과 청계천이 있는 곳, 건물이 빽빽한 을지로와 그 북쪽, 숭례문이 있는 곳. */
const spots = { rails: '-7_-3', stream: '-10_-2', crowded: '-12_-1', north: '-12_-2', gate: '-13_-1' };
/** 전투를 여는 자리. 을지로 한복판과, 숭례문에서 동쪽으로 45m. */
const downtown = ({ middle }) => { const [x, z] = middle(spots.crowded); return [x + 4.6, z - 347.5]; }, east = ({ point }) => { const [x, z] = point(126.975281, 37.560058); return [x + 45, z]; };
/** 화면 넷을 나눠 여는 벌. 한 벌이 메모리 1GB를 넘지 않게 여는 조각을 나눴다. 같은 화면의 뒤 벌은 앞 벌에서 찍지 못한 종류를 찾아간다. */
export const parts = {
  walk: { screen: '일반모드', look: walk, keep: [spots.rails] },
  stream: { screen: '일반모드', look: stream, keep: [spots.stream], last: true },
  lap: { screen: '전투', battle: true, look: lap, keep: [spots.crowded, spots.north], home: downtown },
  sights: { screen: '전투', battle: true, look: sights, keep: [spots.gate, spots.stream, spots.rails], home: east, last: true },
};

const sent = new WeakSet(), layered = new Set();
globalThis.__layered = texture => layered.add(texture);
/** GPU에 올린 뒤 페이지에서 버리는 배열과 그림을 게임이 버리는 함수로 버린다. 검사에는 올리는 GPU가 없어 그대로 쌓인다.
 * 색인은 늘 남기고, 자리는 구간의 상자(spans.boxes)가 없는 메시에서 읽으므로 남긴다. 셰이더를 돌려 볼 종류의 배열과 그림도 거기서 읽으므로 남긴다. 여러 장을 겹친 그림은 셰이더를 돌릴 때도 값을 읽지 않는다(glsl.mjs). */
function shed({ scene }) {
  for (const texture of layered) if (texture.onUpdate?.name === 'dropPicture') texture.onUpdate(texture);
  scene.traverse(object => {
    const { geometry, material } = object;
    if (!geometry) return;
    const materials = Array.isArray(material) ? material : [material], fresh = !sent.has(geometry) && !geometry.userData.pooled;
    if (!fresh && !materials.some(each => each && !sent.has(each))) return;
    const kind = kindOf(object, born)?.kind, run = !kind || kinds[kind].paint || kinds[kind].runs;
    if (fresh) sent.add(geometry);
    if (fresh && !run) for (const [name, attribute] of Object.entries(geometry.attributes)) if ((name !== 'position' || geometry.userData.spans) && attribute.onUploadCallback?.name === 'dropArray' && attribute.array) attribute.onUploadCallback();
    for (const each of materials) {
      if (!each || sent.has(each)) continue;
      sent.add(each);
      if (!run) for (const texture of [...Object.values(each), ...each.userData.extraTextures ?? [], ...Object.values(each.uniforms ?? {}).map(uniform => uniform?.value)]) if (texture?.isTexture && texture.onUpdate?.name === 'dropPicture') texture.onUpdate(texture);
    }
  });
  // 버린 배열은 거둬야 자리가 빈다. 저절로 거둘 때까지 두면 한 벌이 1GB를 넘는다. 답은 거두는 때와 상관없다.
  if (process.memoryUsage.rss() > swept + 8e7) { globalThis.gc?.(); swept = process.memoryUsage.rss(); }
}
let swept = 0;

/** 한 기기의 한 벌을 열어 렌더 타깃 크기와 판정 결과를 준다. `seen` 은 같은 화면의 앞 벌에서 찍은 종류다. `more` 는 시험이 작은 장면을 열 때 벌의 값을 바꾸는 것이다. */
export async function drawn({ device, part, seen = [], say = () => {}, more = {} }) {
  let composing;
  const { label, rate, screen, picture: [across, height] } = devices[device], own = { ...parts[part], ...more }, { battle = false, look, keep, last, lag } = own, shooter = makeShooter({ patching: () => Boolean(composing?.patching) }), order = steady(), { wind, settle } = order;
  // 그림의 내용은 세지 않는다. 그림을 압축하는 확장이 없다고 답해 압축에 드는 시간과 메모리를 쓰지 않는다. 보내는 메시와 단계는 같다.
  const stand = { ...shooter.stand, extensions: { has: name => !/compressed_texture/.test(name) } };
  const open = Object.assign(await openMap({ keep, region: 'mapo', fights: battle, deployment: battle, stand, gl: shooter.gl, screen, picture: [across, height], order, blank: true, lag }), { owners, thrown });
  const { world, renderer, module } = open, [{ drawRules }, { touch }, { regionLight }] = await Promise.all(['shared/draw-rules.js', 'world-real/picture-size.js', 'lighting.js'].map(module));
  if (touch !== screen.touch) throw new Error(`${label}으로 열었는데 게임은 ${touch ? '손가락 화면' : '데스크톱'}으로 봅니다.`);
  // 화면 밖 덩이를 고르는 쪽과 셰이더가 같은 그림 높이를 읽게 한다.
  world.film.resize(battle);
  const pictureSize = [world.film.picture.width, world.film.picture.height];
  if (battle) ({ composing } = await module('battle/shadow.js'));
  const { update } = world, beat = { ms: 1000 / rate };
  world.update = (...given) => { wind(beat.ms); return update(...given); };
  // 낮의 해. 해의 자리가 있어야 그림자를 그리는 눈이 제자리에 선다.
  world.light('day', regionLight('day'), 20);
  const view = makeView({ shooter, renderer, height, seen }, drawRules({ battle, touch }), drawRules({ touch, alone: true }));
  await look(world, view, {
    ...own, rate, beat, renderer, module, aspect: across / height, open, say, touch, spots, states, lengths, settle, shed: () => shed(world), flown: () => flown,
    frameOf: steps => shooter.frame(renderer, steps), shadowsOf: ({ scene, sun }, camera) => shooter.shadows(renderer, sun, scene, camera),
  });
  return { name: `${label} ${own.screen}`, pictureSize, ...view.close(last) };
}

/** 표가 없는 화면은 가린 데서만 보이는 재질로 보낸 것을 장마다 한 줄에 적는다. 오클루전에서 견주지 않는 만큼 얼마나 보내는지 늘 보이게 한다. */
function throughOf(shots) {
  const seen = shots.map(({ name, rows }) => { let calls = 0, triangles = 0; for (const { through } of rows.values()) if (through) { calls += through.calls; triangles += through.triangles; } return calls && `${name} ${calls} / ${Math.round(triangles)}`; }).filter(Boolean);
  return seen.length ? '가린 데서만 보이는 재질(GreaterDepth)의 드로우콜 / 트리스: ' + seen.join(', ') : undefined;
}

/** 한 화면의 장을 모으고 판정한다. `alone` 은 구역만 연 지도의 조건표다. 그 지도의 장은 그 표로 견준다. */
function makeView({ shooter, renderer, height, seen }, rules, alone) {
  const shots = [], found = [], coverScenes = [];
  let drawing, table;
  /** 지금 장면을 한 장 찍는다. `spot` 은 보는 곳, `above` 는 위에서 볼 때 화면 가운데의 땅, `region` 은 구역만 연 지도인지다. */
  function take({ scene, sun }, camera, name, { spot, away, above, region }) {
    // 전투는 카메라가 자리를 잡은 뒤 여기서 이펙트와 묶음의 끝, 가림을 정한다(world-real/map/picture.js 의 차례).
    drawing?.begin();
    try { return count({ scene, sun }, camera, name, { spot, away, above, region }); } finally { drawing?.end(); }
  }
  function count({ scene, sun }, camera, name, { spot, away, above, region }) {
    scene.updateMatrixWorld();
    const eye = camera.clone(), draws = shooter.shoot(renderer, scene, camera), own = region ? alone : rules, shot = { name, away, above, camera: eye, height, focus: spot.clone(), rules: own };
    // 물체가 움직이므로 그림자를 그리기 전에 화면부터 센다.
    Object.assign(shot, sorted(draws, { camera: eye, height, rules: own, born, scene, renderer }));
    shot.cast = sorted([], { camera: eye, height, rules: own, born, shadow: shooter.shade(renderer, sun, scene, camera) }).cast;
    return shot;
  }
  /** 이 화면에 있어야 하는데 앞 벌에서도 여기서도 아직 찍히지 않은 종류. */
  const missing = () => unseen(shots, rules).filter(kind => !seen.includes(kind));
  return {
    rules, missing, born,
    /** 장면을 만들지 못한 까닭. */
    lack(why) { found.push({ slot: '장면', kind: '전투 장면', why }); },
    /** 구간마다의 표와 상한을 넘은 줄. */
    report(text, over) { table = text; found.push(...over); },
    /** 전투의 그리기 앞뒤에 부르는 것(`battle.drawn`). */
    draws(own) { drawing = own; },
    /** 아직 찍히지 않은 종류가 놓인 자리. 숨겨 둔 메시와 아직 비어 있는 묶음까지 찾아 가까운 차례로 `[종류, [{ at, face }, …]]` 를 준다. `face` 는 벽에 붙은 것이 바라보는 쪽이다. */
    places({ scene }, { x, z }) {
      const wanted = new Set(missing()), found = new Map(), join = (kind, at, face) => { if (wanted.has(kind)) found.set(kind, [...found.get(kind) ?? [], { at, face, far: Math.hypot(at.x - x, at.z - z) }]); };
      scene.updateMatrixWorld();
      for (const { parent, what, spots } of placed) {
        let root = parent; while (root.parent) root = root.parent;
        const kind = root === scene && (typeof what === 'string' ? kindOfName(what) : kindOf(what, born))?.kind;
        if (kind) for (const [px, py, pz, face] of spots) join(kind, new Vector3(px, py, pz).applyMatrix4(parent.matrixWorld), face);
      }
      scene.traverse(object => {
        if (!(object.isMesh || object.isLine)) return;
        const kind = kindOf(object, born)?.kind;
        if (!wanted.has(kind)) return;
        const { geometry } = object;
        if (!geometry.boundingSphere) geometry.computeBoundingSphere();
        const spots = object.isInstancedMesh ? Array.from({ length: object.count }, (_, i) => new Vector3().setFromMatrixPosition(new Matrix4().fromArray(object.instanceMatrix.array, i * 16))) : geometry.boundingSphere.radius > 0 ? [geometry.boundingSphere.center.clone()] : [];
        for (const at of spots) join(kind, at.applyMatrix4(object.matrixWorld));
      });
      return [...found].map(([kind, all]) => [kind, all.sort((a, b) => a.far - b.far).slice(0, 6)]);
    },
    add(...given) { shots.push(take(...given)); },
    /** 셰이더의 시각을 알려고 버리는 장. */
    skip(...given) { take(...given); },
    /** 가림을 묻는 함수가 늘 아니라고, 늘 그렇다고 답하게 하고 한 장씩 찍는다. */
    async covered(run, ...given) {
      const { asked, hid } = cover, take2 = async force => { cover.force = force; await run(); return take(...given); };
      const free = await take2(false), shut = await take2(true);
      cover.force = undefined;
      coverScenes.push(coverCounts({ free, shut }, shut.rules));
      found.push(...judgeCover({ free, shut, asked, hid }, { rules, born }));
    },
    /** 장면에 서 있는 모든 것의 종류와 경계를 본다. */
    survey({ scene }) {
      scene.traverse(object => {
        if (!(object.isMesh || object.isPoints || object.isLine || object.isSprite)) return;
        const kind = kindOf(object, born)?.kind, why = uncullable(object, boundless);
        if (!kind) found.push({ kind: '모르는 메시 ' + nameOf(object, born), slot: '종류', why: '표에 없는 메시가 월드에 있습니다' });
        if (why) found.push({ kind: kind ?? '모르는 메시', label: rules[kind]?.label, slot: '화면 밖 컬링', why, at: nameOf(object, born) });
      });
    },
    /** `last` 는 이 화면의 마지막 벌인지다. 그때까지 찍히지 않은 종류를 적는다. */
    close(last) {
      const left = missing();
      if (last) for (const kind of left) found.push({ kind, label: rules[kind].label, slot: '장면', why: '어느 장에도 나오지 않아 셀 수 없습니다. 이 화면에 원래 없는 종류면 조건표에 absent 로 적고, 있으면 장면 검사가 불러냅니다' });
      for (const [own, list] of Map.groupBy(shots, shot => shot.rules)) found.push(...judge(list, { rules: own, born }));
      // 만든 자리와 까닭이 같은 것은 이름이 달라도 한 줄로 모으고 수를 센다.
      const lines = new Map();
      for (const row of found) { const key = [row.kind, row.slot, row.why, row.at?.split(' ').at(-1)].join('|'), same = lines.get(key); if (same) same.more++; else lines.set(key, { ...row, more: 0 }); }
      return { found: [...lines.values()], table: table ?? throughOf(shots), cover: coverScenes, seen: Object.keys(rules).filter(kind => rules[kind].label && !left.includes(kind)) };
    },
  };
}
