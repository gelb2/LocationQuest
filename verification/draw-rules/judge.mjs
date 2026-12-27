// 정본: [장면 검사](../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 여러 자리에서 센 장을 조건표와 견준다. 표의 값이 실제 메시에 닿는지 본다.
import { Sphere } from 'three';
import { pixelScale, stageOf } from '../../game-map/src/shared/draw-rules.js';
import { kindOfFile, kindOfName, kinds } from './scene.mjs';
import { piecesOf, trianglesOf } from './shots.mjs';

/** 봐준 거리. 칸으로 고르는 종류는 칸의 가장 가까운 것으로 정하므로, 64m 칸의 대각선만큼 옆으로 더 가까운 것이 있다고 본다. 높이는 봐주지 않는다. */
function leastMetres({ unit }, { middle: { x, y, z }, metres, size }, { position }) {
  if (!/칸|구간/.test(unit)) return metres;
  return Math.max(0, Math.hypot(Math.max(0, Math.hypot(x - position.x, z - position.z) - 64 * Math.SQRT2), y - position.y) - size / 2);
}

/** 메시의 종류. 이름, 재질의 이름, 부모의 이름, 만든 파일의 차례로 본다. 아무 데서도 모르면 없다. 여러 물체를 모아 그리는 묶음은 `born.source` 가 주는 원래 물체로 본다. */
export function kindOf(object, born, material) {
  const source = born?.source?.(object);
  if (source) return kindOf(source, born);
  const own = material?.name?.startsWith('Impostor ') && kindOfName(material.name);
  if (own) return own;
  const names = [object.name, ...[object.material].flat().map(each => each?.name), object.userData.part && 'part ' + object.userData.part];
  for (let up = object.parent; up; up = up.parent) names.push(up.name);
  for (const name of names) { const found = name && kindOfName(name); if (found) return found; }
  for (const place of born?.(object) ?? []) { const found = kindOfFile(place.replace(/:\d+$/, '')); if (found) return found; }
}

/** 이 메시가 임포스터로 서는 종류들. 'Impostor roofRoom roofPiece' 처럼 여럿을 맡을 수 있고, 먼 건물 상자처럼 여러 줄에 적힌 이름도 있다. */
function standsFor({ object, material }) {
  const names = [object.name, material?.name, ...[object.material].flat().map(each => each?.name)].filter(Boolean);
  return Object.keys(kinds).filter(kind => names.some(name => name.startsWith('Impostor ') ? name.split(' ').includes(kind) : kinds[kind].stands?.some(start => name.startsWith(start))));
}

/** 메시의 이름과 만든 자리. 묶음에 든 것은 원래 물체의 것을 적는다. */
export function nameOf(object, born) {
  const source = born?.source?.(object), mesh = source ?? object, place = born?.(mesh)?.[0];
  return `'${mesh.name || [mesh.material].flat()[0]?.name || '이름 없음'}'${source ? ` (${object.name})` : ''}${place ? ' ' + place : ''}`;
}

/** 여러 메시로 된 유닛은 한 기의 긴 변과 거리로 단계를 고른다. 전투 무리 바로 아래의 조상이 같은 것을 한 기로 본다. */
function wholes(rows, camera) {
  for (const { pieces } of rows.values()) {
    const units = new Map();
    for (const piece of pieces) {
      let root;
      for (let up = piece.object; up.parent; up = up.parent) if (up.parent.name === 'Battle') root = up;
      if (root && root !== piece.object) units.set(root, [...units.get(root) ?? [], piece]);
    }
    for (const [{ uuid: unit }, parts] of units) {
      const all = new Sphere(parts[0].at.clone(), parts[0].radius);
      for (const { at, radius } of parts) all.union(new Sphere(at, radius));
      // 여러 기를 한 번에 그리는 묶음은 한 기가 아니다. 궤도 조각처럼 한 기 안에서 되풀이되는 것만 합친다.
      if (all.radius > 20) continue;
      const metres = Math.max(0, all.center.distanceTo(camera.position) - all.radius);
      for (const part of parts) Object.assign(part, { metres, size: all.radius * 2, middle: all.center, unit });
    }
  }
}

/** 한 장을 종류마다 모은다. `camera` 의 자리에서 잰 거리와 그 거리의 단계를 붙인다. 물체가 움직이므로 센 자리에서 바로 부른다. */
export function sorted(draws, { camera, height, rules, born }) {
  const shown = new Set(), rows = new Map(), strange = new Map(), empty = [], scale = pixelScale(camera, height);
  for (const draw of draws) {
    const found = kindOf(draw.object, born, draw.material);
    if (trianglesOf(draw)) for (const kind of standsFor(draw)) shown.add(kind);
    if (!found) { strange.set(draw.object, draw); continue; }
    const { kind, stand } = found, rule = rules[kind], triangles = trianglesOf(draw);
    if (draw.object.isMesh && !triangles) empty.push({ kind, draw });
    const row = rows.get(kind) ?? { triangles: 0, pieces: [] };
    row.triangles += triangles;
    if (triangles) for (const piece of piecesOf(draw)) row.pieces.push({ ...piece, stand: Boolean(stand), metres: Math.max(0, piece.at.distanceTo(camera.position) - piece.radius), size: piece.radius * 2, middle: piece.at, object: draw.object, material: draw.material });
    rows.set(kind, row);
  }
  wholes(rows, camera);
  for (const row of rows.values()) row.pieces = row.pieces.filter(({ size }) => size > .05);
  for (const [kind, { pieces }] of rows) for (const piece of pieces) piece.stage = stageOf(rules[kind], 0, leastMetres(rules[kind], piece, camera), scale, piece.size);
  return { rows, strange, empty, shown };
}

const placed = ({ at: { x, z }, key }) => key ?? `${x.toFixed(1)} ${z.toFixed(1)}`;

/** `shots` 는 `sorted` 의 답에 `{ name, away, camera, height, focus }` 를 더한 것의 목록이다. `away` 가 있으면 카메라를 물리며 찍은 장이고 `focus` 는 보는 곳이다. */
export function judge(shots, { rules, born }) {
  const found = new Map(), put = (kind, slot, why, object) => { const key = kind + slot; if (!found.has(key)) found.set(key, { kind, label: rules[kind]?.label, slot, why, at: object && nameOf(object, born) }); };
  const needed = new Set(), shown = new Set(shots.flatMap(shot => [...shot.shown]));
  for (const { name, rows, strange, empty } of shots) {
    for (const object of strange.keys()) put('모르는 메시 ' + nameOf(object, born), '종류', '표에 없는 메시가 월드에 있습니다');
    for (const { kind, draw } of empty) put(kind, '빈 드로우콜', `${name}: 삼각형 0개를 보냅니다`, draw.object);
    for (const [kind, { triangles, pieces }] of rows) {
      const rule = rules[kind];
      if (triangles && (!pieces.length || pieces.some(({ stage }) => stage >= rule.picture))) needed.add(kind);
      const far = pieces.filter(({ stage }) => stage >= rule.gone), late = pieces.filter(({ stage, stand }) => !stand && stage === rule.picture);
      if (far.length) put(kind, '끝', `${name}: 끝을 넘은 ${far.length}개를 그립니다(가장 먼 것 ${Math.round(Math.max(...far.map(({ metres }) => metres)))}m)`, far[0].object);
      if (late.length) put(kind, '임포스터', `${name}: 임포스터 자리의 ${late.length}개를 모형으로 그립니다(가장 먼 것 ${Math.round(Math.max(...late.map(({ metres }) => metres)))}m)`, late[0].object);
      const cards = new Map();
      for (const card of pieces) if (card.stand) cards.set(placed(card), [...cards.get(placed(card)) ?? [], card]);
      // 옥상 계단실 위의 물탱크처럼 같은 자리에 쌓인 것은 다른 물건이다. 가운데의 높이가 가까운 것만 같은 것으로 본다.
      const twice = pieces.filter(piece => !piece.stand && cards.get(placed(piece))?.some(card => Math.abs(card.at.y - piece.at.y) < Math.min(card.size, piece.size) / 2));
      if (twice.length) put(kind, '두 번 그림', `${name}: 모형과 임포스터를 함께 그리는 것이 ${twice.length}개입니다`, twice[0].object);
    }
  }
  for (const kind of needed) if (!shown.has(kind) && !shown.has(kinds[kind].with)) put(kind, '임포스터', '임포스터 자리에 있는데 임포스터가 어느 장에서도 나오지 않습니다');
  fewer(shots.filter(({ away }) => away), rules, put);
  return [...found.values()];
}

/** 카메라를 물리면 같은 것이 보내는 삼각형이 단계마다 줄거나 재질이 가벼운 것으로 바뀌어야 한다. 전차와의 거리로 고르면 그대로다.
 * 정책의 LOD가 한 재질 안에서 읽는 수를 줄이는 것인 종류(scene.mjs의 `paint`)는 보낸 명령만으로 알 수 없어 여기서 보지 않는다.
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
        units.set(key, Object.assign(unit, { triangles: unit.triangles + piece.triangles, count: unit.count + 1, late: Math.min(unit.late, piece.stage), now: Math.max(unit.now ?? 0, stageOf(rule, undefined, piece.metres, scale, piece.size)) }));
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

/** `free` 는 아무것도 가리지 않았다고 답하게 한 장, `shut` 은 모두 가렸다고 답하게 한 장이다. 답을 쓰는 종류는 `shut` 에서 사라진다. */
export function judgeCover({ free, shut, asked, hid }, { rules, born }) {
  if (!asked) return [{ slot: '오클루전', why: 'coveredByBuildings 를 한 번도 부르지 않습니다' }];
  const found = hid ? [] : [{ slot: '오클루전', why: `coveredByBuildings 가 ${asked}번 모두 가리지 않았다고 답합니다` }], { rows: before } = free, { rows: after } = shut;
  for (const [kind, { triangles, pieces }] of after) {
    const { fades, behind } = kinds[kind], was = before.get(kind)?.triangles ?? 0;
    if (!fades && !behind && triangles > was * .05) found.push({ kind, label: rules[kind].label, slot: '오클루전', why: `모두 가렸다고 답해도 삼각형 ${Math.round(was)}개 가운데 ${Math.round(triangles)}개를 그대로 보냅니다`, at: pieces[0] && nameOf(pieces[0].object, born) });
  }
  return found;
}
