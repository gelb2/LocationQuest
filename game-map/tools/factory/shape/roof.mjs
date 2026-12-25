// 지붕 규칙(설계서 5.3 지붕 모양·지붕 색·옥상 물건·처마와 파라펫).
import { hullArea, ringArea, extents } from './geometry.mjs';
import { hashId } from '../../../src/mapped/spatial.js';
import { paintedRoof } from './classify.mjs';

const OSM_SHAPE = { flat: 'flat', gabled: 'gable', hipped: 'hip', skillion: 'shed', pyramidal: 'pyramid', dome: 'dome', mansard: 'mansard', gambrel: 'mansard' };
const MATERIAL = { concrete: 'concrete', tile: 'tile', slate: 'slate', metal: 'metal', glass: 'glass', thatch: 'wood', tar: 'concrete', stone: 'concrete' };
const BASE_COLOR = { tile: '#4b4f50', slate: '#7b7f80', metal: '#8d9498', glass: '#7f9299', green: '#6f8a5a', wood: '#7a5a3c' };

/** 윤곽이 거의 볼록해야 hip으로 덮을 수 있다. */
export function coverableByHip(parts) {
  if (parts.length !== 1) return false;
  const area = Math.abs(ringArea(parts[0]));
  const hull = hullArea(parts[0]);
  return hull > 0 && area / hull >= 0.9;
}

// 경사 지붕의 색이 자료에 없으면 평지붕 방수색 대신 서울 주택가에 흔한 기와·금속 지붕 색을 건물마다 나눈다.
const PITCHED_COLORS = ['#a24f38', '#8a4534', '#b0603f', '#44505f', '#3b444d', '#565a5a', '#6a5548'];
export const FUN_COLORS = ['#e8554a', '#f0b429', '#3aa6c9', '#7cc67a', '#d96ba0', '#f28c38'];
const FUN_SHAPE = { platform: 'hip', hall: 'hip', shop: 'gable', kiosk: 'pyramid' };

/** 지붕 모양과 재료와 색. 규칙 번호는 r1~r10. */
export function decideRoof(entry, c) {
  if (c.sub === 'amusement') return { shape: FUN_SHAPE[c.tier] ?? 'hip', material: 'metal', color: FUN_COLORS[hashId(`${c.key}:roof`) % FUN_COLORS.length], rule: `r9${c.tier?.[0] ?? ''}`, colorRule: 'fun' };
  const roof = entry.roof ?? {};
  const material = MATERIAL[roof.material] ?? null;
  const from = roof.from;
  let shape = 'flat', rule = 'r8';
  const adopted = OSM_SHAPE[roof.use] ?? null; // 대조표가 채택한 지붕 모양(검증 V4가 이 값과 견준다)
  if (from === 'o' && adopted) { shape = adopted; rule = 'r1'; }
  else if (c.hanokLike) { shape = 'hanok'; rule = c.hanokAssumed ? 'r2a' : 'r2'; }
  else if (adopted && from !== 'k') { shape = adopted; rule = 'r1r'; }
  else if (from === 'k') { shape = 'gable'; rule = 'r7'; }
  else if (material === 'tile') {
    const { length, width } = extents(c.parts);
    shape = width > 0 && length / width >= 1.3 ? 'gable' : 'hip';
    rule = 'r3';
  } else if (material === 'slate') { shape = 'gable'; rule = 'r4'; }
  else if (material === 'metal') { shape = 'shed'; rule = 'r5'; }
  else if (roof.use === 'dome') { shape = 'dome'; rule = 'r6'; }
  else if (c.pavilion && !material) { shape = 'gable'; rule = 'r10'; } // 전각 구역에서 지붕 자료가 없는 건물
  if (shape === 'hip' && !coverableByHip(c.parts)) { shape = 'flat'; rule += '!concave'; }
  let mat = material ?? (shape === 'hanok' || shape === 'gable' || shape === 'hip' ? (from === 'o' && !c.pavilion ? 'concrete' : 'tile') : 'concrete');
  if (shape === 'hanok') mat = 'tile';
  if (shape === 'flat' && mat !== 'glass' && mat !== 'metal') mat = 'concrete';
  const osmColor = paintedRoof(entry.colours?.roof);
  let color = osmColor, colorRule = 'osm';
  if (!color) {
    colorRule = mat;
    color = mat === 'concrete' ? (c.year > 0 && c.year >= 2000 ? '#8b8e88' : '#5f8a66') : BASE_COLOR[mat];
    if (mat === 'concrete' && c.year === 0) color = '#5f8a66';
    if (mat === 'concrete' && shape !== 'flat' && shape !== 'dome') { color = PITCHED_COLORS[hashId(`${c.key}:roof-color`) % PITCHED_COLORS.length]; colorRule = 'pitched'; }
  }
  return { shape, material: mat, color, rule, colorRule };
}

/** 옥상 물건. 평지붕이고 100㎡ 이상일 때만 붙이고 나머지는 빈 목록이다(자동이 채우지 않게). */
export function decideProps(entry, c, shape, hash) {
  if (shape !== 'flat' || c.areaM2 < 100 || c.sub === 'amusement') return { props: [], rule: 'p0' };
  const props = [];
  if ((entry.lift ?? 0) > 0 || c.floors >= 6) props.push('stair', 'lift');
  if (c.cls === 'house' && c.floors <= 4 && hash('tank') % 3 === 0) props.push('tank');
  if (c.cls === 'commerce' || c.shops) props.push('units');
  if (c.year >= 2010 && (c.cls === 'office' || c.cls === 'culture' || c.cls === 'care' || c.cls === 'education') && hash('garden') % 4 === 0) props.push('garden');
  if (c.areaM2 > 1000 && c.year >= 2005 && hash('solar') % 5 === 0) props.push('solar');
  return { props: props.slice(0, 6), rule: 'p1' };
}
