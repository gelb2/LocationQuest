// 정본: [지상 광고판 모형](../../../SKY-ADS-CANON.md#지상-광고판-모형)
// 지상 광고판 한 자리를 메쉬 조각으로 깎는다: 테두리, 함체(판 뒤 상자), 기둥·브래킷·트러스, 점검 발판, 광고 판. 전광판의 픽셀 격자는 ground.js의 셰이더가 그린다.
// 자리 좌표: 판 가운데가 원점, 판 앞쪽이 +z, 판 크기 w×h(m). 쉘터 광고 상자는 정류장 모형에 이미 있으니 광고 판만 붙인다.
import * as THREE from 'three';
import { tether } from './sites.js';

/** 조각 색(철재·함체). */
export const pieceColor = { frame: '#24282d', cabinet: '#353a40', pole: '#6b7177', bracket: '#4b5157', truss: '#5f666d', walk: '#565d66', plinth: '#8c8f8f', envelope: '#d9dbd6', stripe: '#b8432f', cord: '#4a4d50' };
/** 전광판 픽셀 격자 간격(m). */
export const ledPitch = .08;
/** 조각을 깎는 기준 크기(m). 자리마다 판 크기에 맞춰 가로·세로를 늘이거나 줄여 인스턴스 하나로 그린다. */
export const canonical = { 'wall-screen': [12, 6.75], 'roof-screen': [12, 6.75], 'roof-board': [12, 6.75], 'pole-board': [8, 4], 'pole-screen': [8, 4], column: [1.2, 2.4], shelter: [.98, 1.6], 'media-pole': [1.35, 2.4], 'media-pole-face': [1.35, 2.4], 'roof-floor': [12, 6],
  'pole-board-face': [8, 4], 'pole-screen-face': [8, 4], 'blade-screen': [1.8, 3.2], 'blade-screen-face': [1.8, 3.2], 'wall-cloth': [6, 12], 'plaza-cloth': [16, 8], balloon: [3, 6] };
/** 판 종류마다 땅(또는 옥상·벽)에서 판 아랫변까지 높이. */
export const lift = { 'pole-board': 4, 'pole-screen': 4, 'roof-screen': 2, 'roof-board': 2, column: .3, 'media-pole': 2.6, 'media-pole-face': 2.6, balloon: tether };
/** 크기가 다른 판의 아랫변 높이. 기둥과 다리도 판 세로와 같은 비율로 늘거나 줄어든다. */
export const liftOf = (kind, h) => lift[kind] * h / canonical[kind][1];
/** 옥상 판의 다리 끝 여섯 곳: 판 가운데에서 가로로 u, 앞으로 d m(판 앞쪽이 +). 아래 boardPieces의 다리와 빗대가 서는 곳이다. */
export const roofFeet = w => [-5.5, 0, 5.5].flatMap(u => [-1.1, -3].map(d => [u * w / 12, d]));
/** 미디어폴(세 면 기둥)의 한 변(m). 광고 판 가운데에서 기둥 축까지는 변 / (2√3). */
export const poleSide = 1.5;
export const screens = new Set(['wall-screen', 'roof-screen', 'pole-screen', 'pole-screen-face', 'media-pole', 'media-pole-face', 'blade-screen', 'blade-screen-face']);
/** 두 면 판의 앞면에서 뒷면까지(m). 기둥 광고판은 기둥을, 돌출 전광판은 함체를 사이에 둔다. */
export const backGap = { 'pole-board': 1.9, 'pole-screen': 1.9, 'blade-screen': .36 };
/** 돌출 전광판이 벽에서 떨어진 거리(m). 벽 쪽은 판을 앞에서 보아 왼쪽이다. */
export const bladeOut = .4;

const box = (size, at) => new THREE.BoxGeometry(...size).translate(...at);
/** 두 점 사이를 잇는 각재(굵기 t). */
function beam(a, b, t) {
  const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), length = from.distanceTo(to);
  const geometry = new THREE.BoxGeometry(t, length, t);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize()));
  return geometry.translate(...from.add(to).multiplyScalar(.5).toArray());
}
/** 두 점 사이의 가는 줄(지름 t). 세모 기둥의 옆면만 그린다. */
function cord(a, b, t) {
  const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), length = from.distanceTo(to);
  return new THREE.CylinderGeometry(t / 2, t / 2, length, 3, 1, true).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize())).translate(...from.add(to).multiplyScalar(.5).toArray());
}
/** 판을 두르는 테두리. `folded`: 위아래만 두른다. */
function frame(w, h, t, depth, z, folded) {
  const wide = folded ? w : w + 2 * t, rails = [box([wide, t, depth], [0, h / 2 + t / 2, z]), box([wide, t, depth], [0, -h / 2 - t / 2, z])];
  return folded ? rails : [...rails, box([t, h, depth], [-w / 2 - t / 2, 0, z]), box([t, h, depth], [w / 2 + t / 2, 0, z])];
}

/** 자리 종류와 크기로 조각 목록을 만든다. 돌려준 조각: { piece, geometry }. piece는 pieceColor의 이름 또는 'panel'. `folded`: 여러 벽을 감싼 전광판의 조각. 옆 테두리가 있으면 꺾인 모서리에서 앞으로 튀어나와 옆 조각의 글자를 가린다. */
export function boardPieces(kind, [w, h], folded = false) {
  const pieces = [], put = (piece, ...geometries) => geometries.forEach(geometry => pieces.push({ piece, geometry }));
  put('panel', new THREE.PlaneGeometry(w, h));
  // 정류장 상자, 두 면 판의 뒷면, 벽과 바닥의 천은 광고 면만 그린다.
  if (kind === 'shelter' || kind === 'wall-cloth' || kind === 'plaza-cloth' || Object.hasOwn(backGap, kind.replace(/-face$/u, '')) && kind.endsWith('-face')) return pieces;
  if (kind === 'balloon') {
    // 애드벌룬: 천 위의 풍선(빨간 줄 두 폭), 천 위아래 살, 옥상까지 내려가는 줄.
    const r = 2.5, middle = h / 2 + 1.2 + r, ball = (from, wide) => new THREE.SphereGeometry(r, 5, 10, from, wide).translate(0, middle, 0);
    for (let k = 0; k < 4; k++) put(k % 2 ? 'stripe' : 'envelope', ball(k * Math.PI / 2, Math.PI / 2));
    put('frame', box([w + .1, .08, .08], [0, h / 2 + .04, 0]), box([w + .1, .08, .08], [0, -h / 2 - .04, 0]));
    put('cord', ...[1, -1].flatMap(side => [cord([side * w / 2, h / 2, 0], [0, middle - r, 0], .04), cord([side * w / 2, -h / 2, 0], [0, -h / 2 - 2, 0], .04)]), cord([0, -h / 2 - 2, 0], [0, -h / 2 - lift.balloon, 0], .05));
    return pieces;
  }
  if (kind === 'blade-screen') {
    // 돌출 전광판: 벽에 직각으로 선 함체 앞뒤에 화면이 있고, 벽(−x 쪽)에 브래킷 둘로 매단다.
    const deep = backGap[kind];
    put('frame', ...frame(w, h, .08, deep, -deep / 2));
    put('cabinet', box([w, h, deep - .04], [0, 0, -deep / 2]));
    for (const y of [-h * .35, h * .35]) put('bracket', box([bladeOut, .14, .14], [-w / 2 - .08 - bladeOut / 2, y, -deep / 2]));
    return pieces;
  }
  // 옥상 바닥 현수막: 천을 누르는 가장자리 각목 넷. 판과 함께 하늘을 본다.
  if (kind === 'roof-floor') { put('frame', ...frame(w, h, .12, .1, -.03)); return pieces; }
  if (kind === 'media-pole' || kind === 'media-pole-face') {
    // 미디어폴: 세 면 기둥의 광고 면 하나. 첫 면(media-pole)이 기둥 몸체(삼각 기둥, 아래 안내 상자, 위 덮개)를 함께 가진다.
    put('frame', ...frame(w, h, .05, .06, -.02));
    if (kind === 'media-pole') {
      const apothem = poleSide / (2 * Math.sqrt(3)), radius = poleSide / Math.sqrt(3), base = -h / 2 - lift[kind], top = h / 2 + .5;
      // CylinderGeometry 3각형은 꼭짓점 하나가 +z를 본다. 반 바퀴 돌려 면 하나가 +z(이 광고 면)를 보게 한다.
      const prism = (from, to, r) => new THREE.CylinderGeometry(r, r, to - from, 3).rotateY(Math.PI).translate(0, (from + to) / 2, -apothem - .01);
      put('cabinet', prism(base + 1.2, top, radius));
      put('plinth', prism(base, base + 1.2, radius * 1.12), prism(top, top + .15, radius * 1.1));
    }
    return pieces;
  }
  const t = kind === 'column' ? .06 : Math.max(.12, Math.min(.3, w * .02));
  put('frame', ...frame(w, h, t, kind === 'column' ? .12 : .32, kind === 'column' ? -.04 : -.1, folded));
  if (kind === 'wall-screen') {
    // 벽에서 0.35m 나온 함체와 벽에 박는 브래킷 네 개. 감싼 조각의 함체는 옆 조각의 화면과 겹치지 않게 양 끝을 0.15m씩 줄인다.
    put('cabinet', box([folded ? w - .3 : w, h, .3], [0, 0, -.16]));
    for (const x of [-w / 2 + .4, w / 2 - .4]) for (const y of [-h / 2 + .3, h / 2 - .3]) put('bracket', box([.16, .16, .1], [x, y, -.33]));
  } else if (kind === 'roof-screen' || kind === 'roof-board') {
    // 옥상 바닥(판 아래 2m)에서 서는 다리와 뒤로 버티는 빗대, 가로 보.
    const legs = Math.max(2, Math.round(w / 4)), floor = -h / 2 - lift[kind];
    put('cabinet', box([w, h, .5], [0, 0, -.26]));
    for (let i = 0; i < legs; i++) {
      const x = -w / 2 + .5 + (w - 1) * i / (legs - 1);
      put('truss', box([.22, h + lift[kind], .22], [x, floor + (h + lift[kind]) / 2, -1.1]), beam([x, floor, -3], [x, h / 4, -1.1], .16));
      for (const y of [-h / 2 + .4, h / 2 - .4]) put('bracket', box([.14, .14, .6], [x, y, -.8]));
    }
    for (const y of [floor + .9, 0, h / 2 - .2]) put('truss', box([w, .14, .14], [0, y, -1.1]));
  } else if (kind === 'pole-board' || kind === 'pole-screen') {
    // 땅에서 판 가운데까지 오는 기둥, 머리 보와 버팀대, 판 아래 점검 발판과 난간.
    const ground = -h / 2 - lift[kind];
    // 앞뒤 두 면이 기둥을 사이에 두고 등을 맞댄다.
    const gap = backGap[kind];
    put('cabinet', box([w, h, .45], [0, 0, -.24]), box([w, h, .45], [0, 0, .24 - gap]));
    put('frame', ...frame(w, h, t, .32, .1 - gap));
    put('truss', box([w * .8, .26, .26], [0, 0, .62 - gap]), box([w * .8, .26, .26], [0, -h / 3, .62 - gap]));
    put('pole', new THREE.CylinderGeometry(.32, .38, -ground, 12).translate(0, ground / 2, -.95));
    put('truss', box([w * .8, .26, .26], [0, 0, -.62]), box([w * .8, .26, .26], [0, -h / 3, -.62]));
    for (const x of [-w * .35, w * .35]) put('bracket', beam([0, -h / 2 - .6, -.95], [x, -h / 3, -.62], .14), beam([0, h / 2 * .6, -.95], [x, 0, -.62], .14));
    put('walk', box([w, .06, .7], [0, -h / 2 - .24, .3]), box([w, .04, .04], [0, -h / 2 + .76, .64]));
    for (let x = -w / 2; x <= w / 2 + 1e-6; x += w / 4) put('walk', box([.04, 1, .04], [x, -h / 2 + .26, .64]));
  } else if (kind === 'column') {
    // 광고탑: 받침, 몸통, 덮개.
    put('cabinet', box([w + .1, h + .1, .46], [0, 0, -.25]));
    put('plinth', box([w + .4, lift[kind], .8], [0, -h / 2 - lift[kind] / 2, -.25]), box([w + .4, .14, .8], [0, h / 2 + .12, -.25]));
  }
  return pieces;
}
