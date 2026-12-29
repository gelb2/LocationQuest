// 정본: [장면 검사](../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 여러 자리에서 센 장을 조건표와 견준다. 표의 값이 실제 메시에 닿는지 본다.
import { registerHooks } from 'node:module';
import { GreaterDepth, Sphere, Vector3 } from 'three';
import { hold, pixelScale, pixelsAt, stageOf } from '../../game-map/src/shared/draw-rules.js';
import { looksOf, shaderOf, valuesOf, writtenIn } from './paint.mjs';
import { carOf, isShade, partCars } from './car-notes.mjs';
import { blastModelSize, piecePair, rowOf, sentTwice } from './piece-notes.mjs';
import { isCardName, kindOfFile, kindOfMaker, kindOfName, kinds } from './scene.mjs';
import { frustumOf, outsideBy, piecesOf, trianglesOf } from './shots.mjs';

// 검사가 읽는 모듈에만 옥상 슬롯의 원본을 적는다. 묶음이 커져도 도형은 같은 것을 쓴다.
const roofOrigins = new WeakMap();
const roofSets = new Set(['Roof props stair', 'Roof props tower', 'Impostor roofRoom roofPiece roofFan']);
const propSets = new URL('../../game-map/src/world-real/prop-sets.js', import.meta.url).href;
globalThis.__roofStartRow = ({ name, geometry }, line, list, offset, fade) => {
  if (!roofSets.has(name)) return;
  let rows = roofOrigins.get(geometry);
  if (Math.abs(Math.fround(fade)) === 1) {
    if (!rows) roofOrigins.set(geometry, rows = []);
    rows[line] = { list, offset };
  } else if (rows) rows[line] = undefined;
};
registerHooks({ load(url, context, next) {
  const loaded = next(url, context);
  if (url !== propSets) return loaded;
  const source = Buffer.from(loaded.source).toString('utf8'), anchor = 'return slot;';
  if (source.split(anchor).length !== 2) throw new Error('옥상 묶음에서 제출 줄을 적는 자리를 하나로 정하지 못했습니다.');
  return { ...loaded, source: source.replace(anchor,
    `globalThis.__roofStartRow(set, slot, list, at, dither); ${anchor}`) };
} });

/** 프로그램 이름 외에 실제 셰이더가 점묘 속성을 읽고 두 부호의 화소를 나누는지 본다. */
function roofStartOf({ geometry, material }, { line, fade }, renderer) {
  if (Math.abs(fade) !== 1) return;
  const origin = roofOrigins.get(geometry)?.[line];
  if (!origin || !material?.customProgramCacheKey().includes('instance-dither')) return;
  const { given: { vertexShader, fragmentShader } } = shaderOf(material, renderer);
  if (vertexShader.includes('lodCover = lodDither;') &&
      fragmentShader.includes('if (lodCover > 0. && screenDither() >= lodCover - 1.) discard;') &&
      fragmentShader.includes('if (lodCover < 0. && screenDither() < -lodCover - 1.) discard;')) return origin;
}

/** 한 번에 고르는 칸의 대각선(m). 칸의 폭은 표의 `unit` 에 적힌 그대로이고, 폭이 적히지 않은 구간과 무리는 64m 다. */
const cellOf = ({ unit }) => /칸|구간|무리/.test(unit) ? Number(/(\d+)m 칸/.exec(unit)?.[1] ?? 64) * Math.SQRT2 : 0;
/** 화면 밖이어도 봐주는 거리(m). 칸으로 고르는 종류는 칸의 대각선, 폭발은 한 번에 고르는 한 폭발의 크기만큼 걸칠 수 있다. */
const spare = rule => cellOf(rule) || (rule.unit === '폭발 하나' ? 40 : 2);

/** 위에서 볼 때 보는 곳 `above` 에서 잰 끝 `limit`(m)을 넘은 것. 여유와 칸의 대각선만큼 봐준다. */
const beyond = (pieces, rule, above, limit) => pieces.filter(({ at, radius }) => Math.hypot(at.x - above.x, at.z - above.z) - radius > limit * (1 + hold) + cellOf(rule));

/** 봐준 거리. 칸으로 고르는 종류는 칸의 가장 가까운 것으로 정하므로, 칸의 대각선만큼 옆으로 더 가까운 것이 있다고 본다. 높이는 봐주지 않는다. */
function leastMetres(rule, { middle: { x, y, z }, metres, size }, { position }) {
  if (!/칸|구간/.test(rule.unit)) return metres;
  return Math.max(0, Math.hypot(Math.max(0, Math.hypot(x - position.x, z - position.z) - cellOf(rule)), y - position.y) - size / 2);
}

/** 메시의 종류. 게임의 상태로 정해지는 것(`born.state`: 부서진 적, 떨어진 포탑, 끊긴 상판), 재질을 빌려 쓰는 파일(scene.mjs의 `by`), 이름, 재질의 이름, 부모의 이름, 만든 파일의 차례로 본다. 아무 데서도 모르면 없다. 여러 물체를 모아 그리는 묶음은 `born.source` 가 주는 원래 물체로 보고, 그것도 모르면 재질의 이름으로 본다. */
export function kindOf(object, born, material) {
  const source = born?.source?.(object);
  if (source) return kindOf(source, born, material) ?? kindOfName([object.material].flat()[0]?.name);
  const state = born?.state?.(object);
  // 끊긴 상판은 멀쩡한 다리와 같은 재질의 단계를 쓴다. 그린 재질이 임포스터면 임포스터다.
  if (state) return { kind: state, stand: [material?.name, object.name].some(name => Boolean(name && kindOfName(name)?.stand)) };
  const own = material?.name?.startsWith('Impostor ') && kindOfName(material.name);
  if (own) return own;
  const places = (born?.(object) ?? []).map(place => place.replace(/:\d+$/, '')), maker = kindOfMaker(places);
  if (maker) return maker;
  const names = [object.name, ...[object.material].flat().map(each => each?.name), object.userData.part && 'part ' + object.userData.part];
  for (let up = object.parent; up; up = up.parent) names.push(up.name);
  for (const name of names) { const found = name && kindOfName(name); if (found) return found; }
  for (const place of places) { const found = kindOfFile(place); if (found) return found; }
}

/** 이 메시가 임포스터로 서는 종류들. 'Impostor roofRoom roofPiece' 처럼 여럿을 맡을 수 있고, 먼 건물 상자처럼 여러 줄에 적힌 이름도 있다. */
function standsFor({ object, material }) {
  const names = [object.name, material?.name, ...[object.material].flat().map(each => each?.name)].filter(Boolean);
  return Object.keys(kinds).filter(kind => names.some(name => name.startsWith('Impostor ') ? name.split(' ').includes(kind) : kinds[kind].stands?.some(start => name.startsWith(start))));
}

/** 메시의 이름과 만든 자리. 이름이 없으면 그 자리를 부른 다른 파일의 자리까지 적는다. 묶음에 든 것은 원래 물체의 것을 적는다. */
export function nameOf(object, born) {
  const source = born?.source?.(object), mesh = source ?? object, name = mesh.name || [mesh.material].flat()[0]?.name, all = born?.(mesh) ?? [], file = at => at?.split(':')[0], place = [all[0], name ? undefined : all.find(at => file(at) !== file(all[0]))].filter(Boolean).join('<');
  return `'${name || '이름 없음'}'${source ? ` (${object.name})` : ''}${place ? ' ' + place : ''}`;
}

/** 여러 메시로 된 유닛은 한 기의 긴 변과 거리로 단계를 고른다. 전투 무리 바로 아래의 조상이 같은 것을 한 기로 본다. 셰이더를 돌려 본 낱개(`looks`)는 삼각형 하나의 크기라 그 한 기의 값으로 바꾼다.
 * 적은 게임이 단계를 고르는 거리와 길이(`born.whole`)로 잰다. 몸은 기종마다 한 번에 그리고 유리만 제 메시로 남아, 남은 메시를 합치면 한 기보다 작다. 부서진 건물의 바닥판은 이끄는 기둥(`userData.lead`)의 거리로 함께 바뀐다. */
function wholes(rows, camera, frustum, born) {
  const rootOf = object => { let root; for (let up = object; up.parent; up = up.parent) if (up.parent.name === 'Battle') root = up; return root; };
  for (const { pieces, looks } of rows.values()) {
    const units = new Map();
    for (const piece of pieces) {
      const { lead } = piece.object.userData, one = born?.whole?.(piece.object);
      if (lead?.geometry.boundingSphere) { const { center, radius } = lead.geometry.boundingSphere.clone().applyMatrix4(lead.matrixWorld); piece.metres = Math.max(0, center.distanceTo(camera.position) - radius); }
      const root = one?.root ?? rootOf(piece.object);
      if (root && root !== piece.object) { const unit = units.get(root) ?? { one, parts: [] }; unit.parts.push(piece); units.set(root, unit); }
    }
    for (const [root, { one, parts }] of units) {
      const all = new Sphere(parts[0].at.clone(), parts[0].radius);
      for (const { at, radius } of parts) all.union(new Sphere(at, radius));
      // 여러 기를 한 번에 그리는 묶음은 한 기가 아니다. 궤도 조각처럼 한 기 안에서 되풀이되는 것만 합친다.
      if (all.radius > 20) continue;
      const metres = one ? one.metres ?? one.at.distanceTo(camera.position) : Math.max(0, all.center.distanceTo(camera.position) - all.radius);
      const out = outsideBy(frustum, all.center, all.radius) > 2, whole = { metres, size: one?.size ?? all.radius * 2, middle: one?.at ?? all.center, unit: root.uuid, out };
      for (const part of parts) Object.assign(part, whole);
      for (const look of looks) if (rootOf(look.object) === root) Object.assign(look, whole);
    }
  }
}

/** 먼 상자 묶음(world-real/detail-range/boxes.js)은 여러 종류를 한 번에 그린다. 낱개마다 제 종류(`own`)를 붙이고, 끝을 상자보다 큰 것으로 정하는 종류에는 그 길이(`whole`, m)도 붙인다.
 * 게임이 상자를 적을 때 넘긴 종류(box-notes.mjs)를 쓴다. 넘기지 않은 줄은 묶음의 이름에 적힌 종류 가운데 그 자리에 아직 설 수 있는 것(`stands`)으로 본다. 거리의 끝이 가장 먼 것과 화소로 정한 끝을 모두 넘어야 끝을 넘은 것이다.
 * 하나씩 고르는 종류(칸이 없는 것)는 물건 하나의 상자(`thing`)를 모두 싼 구로 화면 밖인지(`outside`) 본다. 차가 화면 끝에 걸치면 지붕 상자만 화면 밖일 수 있다. */
function sortBoxes(pieces, object, born, stands, outside) {
  const lines = born?.boxes?.(object), names = lines ? object.name.split(' ').filter(name => kinds[name]) : [];
  if (names.length) for (const piece of pieces) {
    const told = lines.length === object.count ? lines[piece.line] : undefined;
    piece.own = told?.kind ?? names.find(name => stands(piece, name)) ?? names[0];
    piece.whole = told?.size;
    piece.thing = told?.thing; piece.car = told?.car;
  }
  for (const [thing, parts] of Map.groupBy(pieces, ({ thing }) => thing)) if (thing && parts.length > 1) {
    const all = new Sphere(parts[0].at.clone(), parts[0].radius);
    for (const { at, radius } of parts) all.union(new Sphere(at, radius));
    const out = outside(parts[0].own, all);
    if (out !== undefined) for (const part of parts) part.out = out;
  }
  return pieces;
}

/** 단계를 바꾸는 0.25초 동안 앞 단계(-1 - 몫)와 새 단계(1 + 몫)는 서로 반대 화소에 남아(world-real/lod.js의 instanceDither) 화소마다 하나만 그린다. 몫이 같은 한 쌍이면 앞 단계에 떠나는 것의 이름을 붙여, 같은 자리에 함께 선 것으로 세지 않는다.
 * 점묘가 없는 바닥 그늘(`polygonOffset`, world-real/traffic.js의 Moving shade)은 어느 쪽으로 바뀌든 모형이 있는 동안 그 밑에 남으므로 모형과 같은 쪽이다. 높이가 겹치는 임포스터가 점묘로 들어오는 중이면 모형과 함께 떠나는 것에 넣고, 임포스터가 떠나는 중이면 들어오는 모형과 함께 그대로 둔다.
 * 달리는 차는 어느 차의 것인지 알면 자리 대신 차로 짝을 맞춘다(car-notes.mjs의 `partCars`). 서로 다른 차로 알려진 둘은 자리가 같아도 짝이 아니다. */
function partFading(pieces) {
  const dithered = ({ fade, material }) => Math.abs(fade) > 1 && Math.abs(fade) < 2 && material?.customProgramCacheKey().includes('instance-dither'), coming = Map.groupBy(pieces.filter(piece => piece.fade > 0 && dithered(piece)), placed);
  const mayPair = (a, b) => !a.car || !b.car || a.car === b.car, over = shade => coming.get(placed(shade))?.some(card => card.stand && mayPair(card, shade) && Math.abs(card.at.y - shade.at.y) < Math.min(card.size, shade.size) / 2);
  partCars(pieces, dithered, placed);
  for (const piece of pieces) if (!piece.settled && (piece.fade < 0 && dithered(piece) && coming.get(placed(piece))?.some(other => other.stand !== piece.stand && mayPair(other, piece) && Math.abs(other.fade + piece.fade) < 1e-4) || isShade(piece) && over(piece))) piece.key = 'leaving ' + placed(piece);
}
/** 단계를 거리로 가르는 종류를 같은 자리에서 견줄 세 거리(m): 가까운 것, LOD, 임포스터 자리. */
const stopsOf = ({ lod, impostor }) => lod.m?.[0] ? [lod.m[0] / 2, (lod.m[0] + impostor.m) / 2, impostor.m * 1.3] : undefined;
/** 셰이더를 돌려 본 낱개. 판의 이름이고 그림을 한 번 이하로, 멈춘 자리에서 읽으면 임포스터로 센다. */
function looked(draw, kind, stand, context) {
  const { looks, ...rest } = looksOf(draw, { ...context, stops: stopsOf(context.rules[kind]) }), card = (isCardName(kind, draw.object.name) || isCardName(kind, draw.material?.name ?? '')) && rest.card();
  return { ...rest, pieces: looks.map(look => ({ ...look, stand: stand || card && look.reads <= 1 && !look.moving, source: rest.source })) };
}
/** 가린 데서만 보이는 재질인가. 재질의 깊이 비교 값만 본다. */
export const seenThrough = ({ object, material }) => (material ?? object.material)?.depthFunc === GreaterDepth;

const pieceEye = new Vector3();
/** piece-paint.js가 단계를 고를 때 쓰는 원래 모형의 화소. 표의 값과 도형을 확인한 행만 잰다. */
function pieceReadPixels({ object, material, geometry, instances }, { source, stand }, from, { camera, scale, height, rules }) {
  if (stand || !from || from.stood || from.page !== object || from.index < 0 || from.index >= instances ||
      from.geometry !== geometry || from.matrix[15] !== 1) return;
  const uniforms = source?.given?.uniforms, box = geometry.boundingBox;
  const { lod, impostor } = rules.blast, edges = uniforms?.stageEdges?.value, long = uniforms?.pieceLong?.value;
  if (!box || !(long > 0) || uniforms.tall?.value !== height || edges?.x !== lod.px[0] || edges?.y !== impostor.px ||
      !material.customProgramCacheKey().endsWith('|piece')) return;
  if (long !== Math.max(box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z)) return;
  const m = from.matrix, size = long * Math.max(Math.hypot(m[0], m[1], m[2]), Math.hypot(m[4], m[5], m[6]), Math.hypot(m[8], m[9], m[10]));
  const metres = pieceEye.fromArray(m, 12).applyMatrix4(object.matrixWorld).applyMatrix4(camera.matrixWorldInverse).length();
  const pixels = pixelsAt(scale, size, metres);
  if (Number.isFinite(pixels) && pixels > 0) return pixels;
}

/** 한 장을 종류마다 모은다. `camera` 의 자리에서 잰 거리와 그 거리의 단계를 붙인다. 물체가 움직이므로 센 자리에서 바로 부른다.
 * `scene` 과 `renderer` 를 주면 `paint` 와 `runs` 인 종류의 셰이더를 돌려 본다. `shadow` 는 그림자를 그린 명령의 목록이다. */
export function sorted(draws, { camera, height, rules, born, scene, renderer, shadow = [] }) {
  const shown = new Set(), rows = new Map(), strange = new Map(), empty = [], broken = [], scale = pixelScale(camera, height), frustum = frustumOf(camera), context = { camera, height, scene, renderer, rules, scale };
  /** 화면 밖인가. 비스듬한 긴 줄기는 두 끝이 긴 변의 절반을 반지름으로 한 공 밖에 있다. 공이 밖이면 셰이더가 세운 꼭짓점을 다 재어, 같은 여유로 한 번 더 본다. */
  const gone = ({ at, radius, beyond }, seen, spared) => outsideBy(seen, at, radius) > spared && (!beyond || beyond(seen) > spared);
  const about = (draw, { kind }, each, seen = frustum) => {
    const { object, material } = draw, from = rowOf(object, each.line);
    const blastSize = kind === 'blast' && seen === frustum ? blastModelSize(from, camera, scale) : undefined;
    const readPixels = kind === 'blast' && seen === frustum ? pieceReadPixels(draw, each, from, context) : undefined;
    const roofStart = kind === 'roofRoom' && seen === frustum ? roofStartOf(draw, each, renderer) : undefined;
    return { ...each, metres: each.box ? each.box.distanceToPoint(camera.position) : Math.max(0, each.at.distanceTo(camera.position) - each.radius), middle: each.at, size: each.size ?? each.long ?? each.radius * 2, object, material, from, blastSize, readPixels, roofStart, car: carOf(object, each.line), out: gone(each, seen, spare(rules[kind])) };
  };
  /** 종류 `kind` 의 칸만큼 봐준 거리에서, 낱개의 제 종류(`own`)로 고른 단계. */
  const staged = (kind, piece, own = piece.own ?? kind) => stageOf(rules[own], 0, leastMetres(rules[kind], piece, camera), scale, piece.reads === undefined ? piece.whole ?? piece.size : piece.size * 1.5);
  for (const draw of draws) {
    const found = kindOf(draw.object, born, draw.material);
    if (trianglesOf(draw)) for (const kind of standsFor(draw)) shown.add(kind);
    if (!found) { strange.set(draw.object, draw); continue; }
    const { kind } = found, stand = Boolean(found.stand), triangles = trianglesOf(draw), row = rows.get(kind) ?? { triangles: 0, pieces: [], looks: [], dead: [], away: [], sent: 0 };
    if (stand && triangles) shown.add(kind);
    if (draw.object.isMesh && !triangles) empty.push({ kind, draw });
    row.triangles += triangles; row.sent++;
    const part = row[seenThrough(draw) ? 'through' : 'front'] ??= { calls: 0, triangles: 0 };
    part.calls++; part.triangles += triangles;
    if (!part.most || triangles > part.most.triangles) part.most = { object: draw.object, material: draw.material, triangles };
    let pieces, laid = stand;
    if (scene && (triangles || draw.object.isPoints) && (kinds[kind].paint || kinds[kind].runs)) {
      try {
        const seen = looked(draw, kind, stand, context), all = seen.pieces.map(piece => about(draw, found, piece));
        row.looks.push(...all);
        if (all.some(piece => piece.stand)) shown.add(kind);
        laid ||= all.length > 0 && all.every(piece => piece.stand);
        if (seen.dead > 8 && seen.dead * 2 > seen.rows) row.dead.push({ draw, dead: seen.dead, rows: seen.rows });
        if (kinds[kind].runs && seen.away) row.away.push({ draw, away: seen.away, cells: seen.cells });
        if (seen.ranges === 1 && seen.rows || kinds[kind].runs) pieces = all;
        // 칸으로 보낸 것은 칸이 화면에 드는지로 본다. 고른 삼각형 하나가 화면 밖인 것은 어긴 것이 아니다.
        if (kinds[kind].runs && seen.cells) for (const piece of all) piece.out = false;
      } catch (error) { broken.push({ kind, draw, why: error.message }); }
    }
    if (triangles) row.pieces.push(...sortBoxes(pieces ?? piecesOf(draw).map(piece => ({ ...about(draw, found, piece), stand: laid })), draw.object, born, (piece, own) => staged(kind, piece, own) < rules[own].gone, (own, { center, radius }) => cellOf(rules[own]) ? undefined : outsideBy(frustum, center, radius) > spare(rules[own])));
    rows.set(kind, row);
  }
  wholes(rows, camera, frustum, born);
  for (const row of rows.values()) row.pieces = row.pieces.filter(({ size }) => size > .05);
  for (const [kind, { pieces, looks }] of rows) for (const piece of new Set([...pieces, ...looks])) piece.stage = staged(kind, piece);
  // 셰이더는 낱개의 가운데에서 돌려 보므로 그 화소가 어느 단계의 자리인지도 가운데로 본다. 가장자리로 재면 LOD 재질로 보낸 42m 밖의 땅이 가까운 땅의 잣대가 된다.
  for (const [kind, { looks }] of rows) for (const look of looks) look.now = stageOf(rules[kind], undefined, look.middle.distanceTo(camera.position), scale, look.size);
  for (const { pieces } of rows.values()) partFading(pieces);
  // 그림자에 넣는 것도 같은 끝을 지키고, 빛의 눈 밖이면 보내지 않는다.
  const cast = new Map(), eyes = new Map();
  for (const draw of shadow) {
    const found = kindOf(draw.object, born, draw.material);
    if (!found) { strange.set(draw.object, draw); continue; }
    if (!eyes.has(draw.seen)) eyes.set(draw.seen, frustumOf(draw.seen));
    const { kind } = found, triangles = trianglesOf(draw), row = cast.get(kind) ?? { triangles: 0, calls: 0, pieces: [], empty: [] };
    row.triangles += triangles; row.calls++;
    if (draw.object.isMesh && !triangles) row.empty.push(draw);
    if (triangles) for (const piece of piecesOf(draw)) { const each = about(draw, found, piece, eyes.get(draw.seen)); if (each.size > .05) row.pieces.push(Object.assign(each, { stage: stageOf(rules[kind], 0, leastMetres(rules[kind], each, camera), scale, each.size) })); }
    cast.set(kind, row);
  }
  return { rows, strange, empty, broken, shown, cast, doubled: sentTwice(draws).map(each => ({ ...each, kind: kindOf(each.draw.object, born, each.draw.material)?.kind })) };
}

/** 이 화면에 있어야 하는데 어느 장에도 나오지 않은 종류. 셀 수 없는 것은 통과가 아니다. */
export function unseen(shots, rules) {
  const seen = new Set(shots.flatMap(({ rows, shown }) => [...rows.keys(), ...shown]));
  return Object.keys(rules).filter(kind => rules[kind].label && !rules[kind].absent && !seen.has(kind));
}

const placed = ({ at: { x, z }, key }) => key ?? `${x.toFixed(1)} ${z.toFixed(1)}`;
/** 놓인 자리가 같은 모형과 임포스터가 한 물건인가. 옥상 계단실 위의 물탱크처럼 같은 자리에 쌓인 것은 다른 물건이라 가운데의 높이가 가까운 것만 본다.
 * 폭발은 한 점에서 크기가 다른 덩이가 여럿 나오고, 곧게 떨어지는 폭탄은 부품이 위아래로 이어진다. 임포스터는 모형의 상자 한가운데에 서므로(battle/piece-stand.js) 가운데가 겹치는 것만 보고, 땅에 덧붙인 판(`polygonOffset`, battle/contact-shades.js)은 그 위에 선 것의 임포스터가 아니라 그늘이고, 한 묶음 안의 두 줄은 크기까지 같을 때만 같은 것이다.
 * 같은 버퍼의 줄이고 주인(paint.mjs의 `ownerOf`)이 다르면 한 점에서 잇달아 난 다른 덩이다. 따로 생긴 불길과 먼지는 한곳에서 겹칠 수 있다. 파편의 원본 행과 따로 등록한 Sprite는 piece-notes.mjs에서 가린다. */
function sameThing({ unit, kind }, piece, card, born) {
  // ±1인 첫 장은 같은 옥상 원본의 한 쌍만 뺀다. 같은 자리에 선 다른 상자도 이 아래에서 견준다.
  const modelStart = piece.roofStart, cardStart = card.roofStart;
  if (modelStart && cardStart && piece.fade === -card.fade &&
      modelStart.list === cardStart.list && modelStart.offset === cardStart.offset) return false;
  const least = Math.min(card.size, piece.size), one = piecePair(kind, piece, card, born);
  if (one !== undefined) return one;
  if (unit !== '폭발 하나') return Math.abs(card.at.y - piece.at.y) < least / 2;
  if (card.material.polygonOffset && !piece.material.polygonOffset) return false;
  if (card.owner && piece.owner && card.owner.rows !== piece.owner.rows) {
    const a = card.owner.effect, b = piece.owner.effect;
    if ((a === 'flame' && b === 'dust') || (a === 'dust' && b === 'flame')) return false;
  }
  if (card.owner && card.owner.rows === piece.owner?.rows && card.owner.key !== piece.owner.key) return false;
  return card.at.distanceTo(piece.at) < least / 10 && (card.object !== piece.object || Math.abs(card.size - piece.size) < least / 20);
}

/** `shots` 는 `sorted` 의 답에 `{ name, away, camera, height, focus }` 를 더한 것의 목록이다. `away` 가 있으면 카메라를 물리며 찍은 장이고 `focus` 는 보는 곳이다. */
export function judge(shots, { rules, born }) {
  const farthest = pieces => Math.round(Math.max(...pieces.map(({ metres }) => metres)));
  const found = new Map(), put = (kind, slot, why, object) => { const key = kind + slot; if (!found.has(key)) found.set(key, { kind, label: rules[kind]?.label, slot, why, at: object && nameOf(object, born) }); };
  // 위에서 볼 때의 임포스터 자리(`impostor.above`)는 끝처럼 보는 곳에서 잰다. 그 안에 선 것은 카메라가 높아도 임포스터 자리가 아니다.
  for (const { rows, above } of shots) if (above) for (const [kind, { pieces, looks = [] }] of rows) {
    const rule = rules[kind], { above: limit } = rule.impostor;
    if (limit === undefined) continue;
    const all = [...new Set([...pieces, ...looks])].filter(({ stand }) => !stand), past = new Set(beyond(all, rule, above, limit));
    for (const piece of all) piece.stage = past.has(piece) ? rule.picture : Math.min(piece.stage, rule.picture - 1);
  }
  const needed = new Set(), shown = new Set(shots.flatMap(shot => [...shot.shown]));
  for (const { name, rows, strange, empty, broken = [], doubled = [], cast = new Map(), above } of shots) {
    for (const { kind = '모르는 메시', draw, count } of doubled) put(kind, '두 번 그림', `${name}: 같은 파편의 줄 ${count}개를 모형과 임포스터로 함께 보냅니다`, draw.object);
    for (const { kind, draw, why } of broken) put(kind, '셰이더', `셰이더를 읽지 못해 셀 수 없습니다: ${why}`, draw.object);
    for (const [kind, { pieces, empty, calls, triangles }] of cast) {
      // 위에서 볼 때는 화면과 같은 끝을 본다. 카메라에서 재기로 한 종류(`end.cast`)만 그대로 카메라에서 잰다.
      const { above: limit, cast: own } = rules[kind].end, far = above && limit !== undefined && own === undefined ? beyond(pieces, rules[kind], above, limit) : pieces.filter(({ stage }) => stage >= rules[kind].gone), out = pieces.filter(piece => piece.out), what = `${name}의 그림자`;
      if (far.length) put(kind, '그림자의 끝', `${what}: 끝을 넘은 ${far.length}개를 그립니다(가장 먼 것 ${farthest(far)}m, 이 종류 ${calls}콜 ${Math.round(triangles)}삼각형)`, far[0].object);
      if (out.length) put(kind, '그림자의 화면 밖', `${what}: 빛의 눈 밖에 있는 ${out.length}개를 보냅니다`, out[0].object);
      if (empty.length) put(kind, '그림자의 빈 드로우콜', `${what}: 삼각형 0개를 ${empty.length}번 보냅니다`, empty[0].object);
    }
    for (const object of strange.keys()) put('모르는 메시 ' + nameOf(object, born), '종류', '표에 없는 메시가 월드에 있습니다');
    for (const { kind, draw } of empty) put(kind, '빈 드로우콜', `${name}: 삼각형 0개를 보냅니다`, draw.object);
    for (const [kind, { triangles, pieces, dead = [], away = [], sent }] of rows) {
      const rule = rules[kind], out = pieces.filter(piece => piece.out);
      if (rule.absent && sent) put(kind, '화면', `${name}: 조건표에 이 화면에 없는 종류로 적혀 있는데 그립니다`, pieces[0]?.object);
      if (out.length) put(kind, '화면 밖', `${name}: 화면 밖에 있는 ${out.length}개를 보냅니다`, out[0].object);
      for (const { draw, away: count, cells } of away) put(kind, '화면 밖', `${name}: ${cells}칸 가운데 화면 밖의 ${count}칸을 보냅니다`, draw.object);
      for (const { draw, dead: count, rows } of dead) put(kind, '빈 줄', `${name}: 보낸 ${rows}줄 가운데 ${count}줄은 아무것도 그리지 않습니다`, draw.object);
      // 파편 모형·상자 선택만 원본 행의 화소로 본다. 끝과 재질 단계에는 기존 표본을 쓴다.
      const atPicture = ({ stage, stand, blastSize }) => !stand && blastSize
        ? stage < rule.gone && blastSize.pixels < rule.impostor.px
        : stage === rule.picture;
      if (triangles && (!pieces.length || pieces.some(piece => piece.stage > rule.picture || atPicture(piece)))) needed.add(kind);
      const far = pieces.filter(({ stage, own = kind }) => stage >= rules[own].gone), late = pieces.filter(piece => !piece.stand && atPicture(piece));
      const { above: limit } = rule.end;
      if (above && limit === 0 && pieces.length) put(kind, '끝', `${name}: 위에서 볼 때는 그리지 않는 종류를 그립니다`, pieces[0].object);
      if (far.length && !(above && limit !== undefined)) for (const [own, past] of Map.groupBy(far, ({ own = kind }) => own)) put(own, '끝', `${name}: 끝을 넘은 ${past.length}개를 그립니다(가장 먼 것 ${farthest(past)}m)`, past[0].object);
      if (above && limit) { const past = beyond(pieces, rule, above, limit); if (past.length) put(kind, '끝', `${name}: 위에서 볼 때의 끝 ${limit}m를 넘은 ${past.length}개를 그립니다`, past[0].object); }
      if (late.length) put(kind, '임포스터', `${name}: 임포스터 자리의 ${late.length}개를 모형으로 그립니다(가장 먼 것 ${farthest(late)}m)`, late[0].object);
      const cards = new Map();
      for (const card of pieces) if (card.stand) cards.set(placed(card), [...cards.get(placed(card)) ?? [], card]);
      const twice = pieces.filter(piece => !piece.stand && (piece.twice || cards.get(placed(piece))?.some(card => sameThing(rule, piece, card, born))));
      if (twice.length) put(kind, '두 번 그림', `${name}: 모형과 임포스터를 함께 그리는 것이 ${twice.length}개입니다`, twice[0].object);
    }
  }
  for (const kind of needed) if (!shown.has(kind) && !shown.has(kinds[kind].with)) put(kind, '임포스터', '임포스터 자리에 있는데 임포스터가 어느 장에서도 나오지 않습니다');
  fewer(shots.filter(({ away }) => away), rules, put);
  lighter(shots, rules, put);
  return [...found.values()];
}

/** 카메라를 물리면 같은 것이 보내는 삼각형이 단계마다 줄거나 재질이 가벼운 것으로 바뀌어야 한다. 전차와의 거리로 고르면 그대로다.
 * 정책의 LOD가 한 재질 안에서 읽는 수를 줄이는 것인 종류(scene.mjs의 `paint`)는 `lighter` 가 본다.
 * 같은 것은 유닛의 뿌리나 놓인 자리로 알아본다. 움직이는 유닛을 한 묶음으로 그려 뿌리가 없으면 한 기의 평균으로 견준다. */
function fewer(shots, rules, put) {
  const sizes = shots.map(({ away, rows, camera, height, focus }) => {
    const kindsSeen = new Map(), scale = pixelScale(camera, height);
    for (const [kind, { pieces }] of rows) if (!kinds[kind].paint) {
      const units = new Map(), rule = rules[kind];
      for (const piece of pieces) {
        if (Math.hypot(piece.middle.x - focus.x, piece.middle.z - focus.z) > 40) continue;
        const key = piece.unit ?? (rule.unit === '한 기' ? '평균' : placed(piece)), unit = units.get(key) ?? { triangles: 0, count: 0, late: Infinity, object: piece.object, paints: new Set() };
        unit.paints.add(piece.material);
        // `late` 는 칸으로 고르는 것까지 봐준 단계, `now` 는 그 거리 그대로의 단계다.
        units.set(key, Object.assign(unit, { triangles: unit.triangles + piece.triangles, count: unit.count + 1, late: Math.min(unit.late, piece.stage), now: Math.max(unit.now ?? 0, stageOf(rules[piece.own ?? kind], undefined, piece.metres, scale, piece.whole ?? piece.size)) }));
      }
      kindsSeen.set(kind, units);
    }
    return { away, kindsSeen };
  });
  for (let i = 1; i < sizes.length; i++) for (let j = 0; j < i; j++) for (const [kind, units] of sizes[i].kindsSeen) {
    let kept = 0, both = 0, told;
    for (const [key, b] of units) {
      const a = sizes[j].kindsSeen.get(kind)?.get(key), each = unit => key === '평균' ? unit.triangles / unit.count : unit.triangles;
      if (!a || b.late <= a.now || each(a) <= 24) continue;
      both++;
      if (each(b) >= each(a) * .95 && [...b.paints].every(paint => a.paints.has(paint))) { kept++; told ??= [each(a), each(b), b.object]; }
    }
    if (kept > both / 2) put(kind, 'LOD', `카메라를 ${sizes[j].away}m에서 ${sizes[i].away}m로 물려도 같은 것 ${both}개 가운데 ${kept}개의 삼각형도 재질도 그대로입니다(${Math.round(told[0])} → ${Math.round(told[1])})`, told[2]);
  }
}

/** 한 재질 안에서 그림을 읽는 수를 줄이는 종류. 표의 자리를 넘은 화소는 가까운 화소보다 적게 읽거나 다른 재질이어야 한다. 이미 한 번만 읽는 것은 더 줄일 것이 없다.
 * 거리로 가르는 종류는 같은 자리를 세 거리에서 돌려 본 수(`levels`)로 견준다. 물거품이나 버리는 화소처럼 자리마다 읽는 수가 다른 것을 거리의 탓으로 보지 않는다.
 * 한 재질이 거리에 따라 스스로 갈리면, 갈리는 자리의 값이 셰이더가 받는 uniform 이나 define 에 있어야 한다. 글에 박힌 숫자는 표를 고쳐도 따라오지 않는다. */
function lighter(shots, rules, put) {
  const all = new Map();
  for (const { rows } of shots) for (const [kind, { looks = [] }] of rows) if (kinds[kind].paint) all.set(kind, [...all.get(kind) ?? [], ...looks]);
  for (const [kind, looks] of all) {
    const { picture, edges } = rules[kind], most = list => Math.max(-1, ...list.map(({ reads }) => reads)), isNear = look => !look.stand && look.now === 0, near = looks.filter(isNear), kept = [];
    const edge = edges[0].px, full = edge * (1 + 2 * hold);
    // 혼합 구간은 원경 위반이나 근경 읽기의 기준에 넣지 않는다.
    const readNear = look => look.readPixels === undefined ? isNear(look) : !look.stand && look.readPixels >= full;
    const nearReads = looks.some(look => look.readPixels !== undefined) ? most(looks.filter(readNear)) : -1;
    for (const [material, own] of Map.groupBy(looks, look => look.material)) {
      const placed = own.filter(({ stand, levels }) => levels && !stand), again = Math.max(-1, ...placed.map(({ levels: [reads = -1] }) => reads)), less = k => placed.some(({ levels }) => levels[k] < levels[k - 1]);
      const levels = [own.filter(isNear), own.filter(({ stage }) => stage > 0 && stage < picture), own.filter(({ stage }) => stage >= picture)].map(most), [close, middle, far] = levels, base = Math.max(close >= 0 ? close : most(near), again);
      const measuredClose = own.some(look => look.readPixels !== undefined) ? most(own.filter(readNear)) : -1;
      const measuredBase = Math.max(measuredClose >= 0 ? measuredClose : nearReads, again);
      kept.push(...own.filter(({ stage, stand, reads, moving, readPixels }) => {
        const far = readPixels === undefined ? stage > 0 : readPixels <= edge;
        const limit = readPixels === undefined ? base : measuredBase;
        return far && !stand && (reads > 1 || moving) && limit >= 0 && reads >= limit;
      }));
      const needed = (own[0].levels ? [less(1) && edges[0], less(2) && edges[picture - 1]] : [middle >= 0 && middle < close && edges[0], far >= 0 && (middle >= 0 ? far < middle : far < close) && edges[picture - 1]]).filter(Boolean).map(({ m, px }) => m ?? px);
      if (!needed.length) continue;
      const has = (values, edge) => values.some(value => [edge, edge ** 2].some(wanted => Math.abs(value - wanted) <= wanted * 1e-3)), values = valuesOf(own[0].source), written = writtenIn(own[0].source);
      for (const edge of new Set(needed)) if (!has(values, edge)) put(kind, '표의 값', has(written, edge) ? `셰이더 글에 표의 ${edge} 이 숫자로 박혀 있습니다. uniform 이나 define 으로 넘깁니다` : `거리에 따라 갈리는 셰이더가 받는 uniform·define 에 표의 ${edge} 이 없습니다`, own[0].object);
    }
    if (kept.length) { const { m, px } = edges[0], [first] = kept; put(kind, 'LOD', `표의 ${m ? m + 'm' : px + '화소'}를 넘은 ${kept.length}곳이 가까운 것과 똑같이 화소마다 그림을 ${first.reads}번 읽습니다${first.moving ? '(움직이는 잡음도 읽습니다)' : ''}`, first.object); }
  }
}

/** 강제 가림을 비교한 두 장의 제출 수만 적는다. `submitted`가 거짓이면 두 장 모두에서 그 종류의 명령을 세지 못했다. */
export function coverCounts({ free, shut }, rules) {
  const counts = {};
  for (const [kind, rule] of Object.entries(rules)) {
    if (!rule.label) continue;
    const before = free.rows.get(kind), after = shut.rows.get(kind);
    const open = before?.front?.calls ?? 0, closed = after?.front?.calls ?? 0;
    const through = Boolean(before?.through?.calls || after?.through?.calls);
    const { fades, behind } = kinds[kind];
    const separate = fades || behind || (through && !open && !closed);
    const path = rule.absent ? 'absent' : separate ? 'separate' : 'target';
    counts[kind] = { path, free: open, shut: closed, submitted: Boolean(open || closed || through) };
  }
  return { name: shut.name, kinds: counts };
}

/** 가림을 모두 참으로 답한 장에서는 보통 재질의 명령 한 건도 남으면 안 된다.
 * 가린 곳에서만 보이는 재질(GreaterDepth), 전차가 가린 건물을 옅게 하는 처리와 하늘의 깊이 비교는 기존 판정을 따른다. */
export function judgeCover({ free, shut, asked, hid }, { rules, born }) {
  if (!asked) return [{ slot: '오클루전', why: 'coveredByBuildings 를 한 번도 부르지 않습니다' }];
  const found = hid ? [] : [{ slot: '오클루전', why: `coveredByBuildings 가 ${asked}번 모두 가리지 않았다고 답합니다` }];
  for (const [kind, { front, pieces, looks }] of shut.rows) {
    const { fades, behind } = kinds[kind];
    if (!front?.calls || fades || behind) continue;
    const { object, material } = front.most, was = free.rows.get(kind)?.front?.triangles ?? 0;
    const drawsIt = each => each.object === object && each.material === material;
    const piece = pieces.find(drawsIt) ?? looks.find(drawsIt), own = piece?.own ?? kind;
    const row = piece?.line === undefined ? '' : `제출 행 ${piece.line} `;
    const at = piece ? `(${piece.at.toArray().map(value => value.toFixed(2)).join(', ')}) ` : '';
    found.push({ kind: own, label: rules[own].label, slot: '오클루전',
      why: `모두 가렸다고 답해도 삼각형 ${Math.round(was)}개 가운데 ${Math.round(front.triangles)}개를 그대로 보냅니다(드로우콜 ${front.calls}회, ${shut.name ?? '가림 비교'})`,
      at: `${row}${at}${nameOf(object, born)}` });
  }
  return found;
}
