// 정본: [거리별로 그리는 것](../../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)
// 성문과 문루의 둘째 단계와 임포스터. 같은 치수와 색으로 짓되, 그 거리에서 보이지 않을 만큼 가는 부품을 놓지 않고 상자의 모를 깎지 않는다.
// 하나는 가늘어도 길거나(깃대, 문의 쇠띠, 기와 얹은 담의 옆선) 줄지어 서서 무늬로 보이는 것(서까래, 처마 끝의 흰 회, 잡상)은 남긴다.
import * as THREE from 'three';
import { drawRules } from '../shared/draw-rules.js';
import { Parts } from './parts.js';
import { touch } from './picture-size.js';
import { levelFor, widthOf } from './span-ranks.js';

/** 1m가 1m 앞에서 차지하는 전투 화면의 화소(draw-rules.js 의 pixelScale). 앞은 아이폰, 뒤는 세로 1080의 데스크톱이다. */
const pixels = touch ? 820 : 1337;
/** 이보다 가는 부품(m)은 그 단계가 시작하는 자리(`from` m)에서 다른 건물의 좁은 면(part-spans.js)처럼 빠진다. */
export const thinnest = (from = drawRules().gate.lod.m[0]) => widthOf(levelFor(drawRules().reach.narrow * from / pixels));
/** 이보다 가늘어도 그 자리에서 이만큼(화소) 넓게 보이는 면은 선으로 보이므로 남긴다. 굵기는 반 화소가 넘어야 한다. */
const lineArea = 16, lineWidth = .5;

/** 길이가 1인 상자에서 두 면씩 세 축을 골라 담은 도형. 번호의 비트가 축(x 1, y 2, z 4)이고, three 의 상자는 축마다 꼭짓점 여덟 개를 차례로 둔다. */
const cubes = Array.from({ length: 8 }, (_, mask) => {
  const { attributes: { position, normal }, index } = new THREE.BoxGeometry(1, 1, 1), axes = [0, 1, 2].filter(axis => mask >> axis & 1);
  const taken = ({ array }) => ({ array: Float32Array.from(axes.flatMap(axis => [...array.subarray(axis * 24, axis * 24 + 24)])) });
  return { attributes: { position: taken(position), normal: taken(normal) }, index: { array: Uint16Array.from(axes.flatMap((axis, at) => [...index.array.subarray(axis * 12, axis * 12 + 12)].map(i => i + (at - axis) * 8))) } };
});
const middleOf = new THREE.Vector3(), turn = new THREE.Quaternion(), angle = new THREE.Euler(), scale = new THREE.Vector3(), place = new THREE.Matrix4();
/** 세 변 가운데 둘째로 긴 것. 막대에서는 굵기, 판에서는 짧은 변이다. */
const middling = (a, b, c) => Math.max(Math.min(a, b), Math.min(Math.max(a, b), c));

/** 도형을 옮긴 뒤의 둘째로 긴 변. */
function breadth({ attributes: { position: { array } } }, move) {
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity], m = move?.isMatrix4 ? move.elements : undefined;
  for (let i = 0; i < array.length; i++) { const axis = i % 3; low[axis] = Math.min(low[axis], array[i]); high[axis] = Math.max(high[axis], array[i]); }
  return middling(...[0, 1, 2].map(axis => (high[axis] - low[axis]) * (m ? Math.hypot(m[axis * 4], m[axis * 4 + 1], m[axis * 4 + 2]) : 1)));
}

export class CoarseParts extends Parts {
  /** 돌은 앞면 한 장으로 놓는다(hanok.js 의 stones). */
  coarse = true;
  /** `far` 는 임포스터다. 기왓골과 처마 밑, 사람은 hanok.js 가 색 띠와 상자로 줄인다. */
  constructor({ from = drawRules().gate.lod.m[0], far = false } = {}) { super(); this.far = far; this.least = thinnest(from); this.area = lineArea * (from / pixels) ** 2; this.line = lineWidth * from / pixels; }
  /** 두 변이 이만한 면이 이 단계에서 보이는가. */
  shows(a, b) { const short = Math.min(a, b); return short >= this.least || short >= this.line && a * b >= this.area; }

  add(geometry, move, hex, finish) {
    const shape = typeof geometry === 'function' ? geometry() : geometry;
    return breadth(shape, move) < this.least ? this : super.add(shape, move, hex, finish);
  }

  /** `row` 는 줄지어 서서 무늬로 보이는 것이다. 작아도 놓는다. */
  box(size, middle, hex, { soft, turn: angles, row = false, ...finish } = {}) {
    // 보이는 면만 놓는다. 얇은 판은 넓은 두 면만 남는다.
    const mask = [0, 1, 2].reduce((mask, axis) => mask | (row || this.shows(size[(axis + 1) % 3], size[(axis + 2) % 3])) << axis, 0);
    if (!mask) return this;
    turn.setFromEuler(angle.set(...angles ?? [0, 0, 0]));
    return super.add(cubes[mask], place.compose(middleOf.set(...middle), turn, scale.set(...size)), hex, finish);
  }

  bar(from, to, radius, hex, shape = {}) {
    if (!this.shows(2 * Math.max(radius, shape.end ?? radius), Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]))) return this;
    // 막대도 `add` 로 놓이므로, 남기기로 한 막대는 굵기를 다시 보지 않는다.
    const { least } = this;
    this.least = 0;
    super.bar(from, to, radius, hex, this.far ? { ...shape, sides: 4 } : shape);
    this.least = least;
    return this;
  }
}
