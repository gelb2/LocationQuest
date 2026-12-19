// 외벽 규칙(설계서 5.2). 위에서부터 처음 맞는 줄을 쓴다. 후보는 외벽 목록 번호(5.1)다.
import { FACADE_PRESETS } from './shared.mjs';
import { structureText, useText } from './classify.mjs';

const BY_NAME = new Map(FACADE_PRESETS.map((p) => [p.name, p.index]));
export const presetIndex = (name) => BY_NAME.get(name);

// 5.2 2번: 글에 든 낱말 → 외벽 번호(적힌 차례대로 본다)
export const BRICK_PRESETS = new Set([0, 2, 12, 13, 14, 15, 16]); // brick-*, brick-long-*
export const KEYWORD_RULES = [['커튼월', 39], ['유리', 39], ['판넬', 34], ['적벽돌', 0], ['화강석', 22], ['드라이비트', 29], ['노출콘크리트', 19]];

const BRICK_STRUCTURE = /벽돌|조적|연와/;

/**
 * 후보를 정한다. c: { cls, floors, year, wood, light, apartment (공동주택 여부) }
 * 돌려주는 값: { rule, list } — rule은 설계서 5.2의 줄 번호(추정 용도로 채운 건 뒤에 i), list는 후보 번호들.
 */
export function facadeCandidates(entry, c) {
  const out = candidatesFor(entry, c);
  // 연면적이 큰 판매·운수시설은 벽돌 외벽을 후보에서 뺀다(명소 전용 모형이 생길 때까지). 낱말 규칙(2)과 OSM 재료(1)는 자료라서 그대로 둔다.
  if (c.large && out.rule !== '2' && out.rule !== '2h') {
    const kept = out.list.filter((i) => !BRICK_PRESETS.has(i));
    return { ...out, list: kept.length ? kept : [22, 32, 36, 42], rule: `${out.rule}L` };
  }
  return out;
}

function candidatesFor(entry, c) {
  const text = `${structureText(entry)} ${useText(entry)}`;
  // 2h: 목구조 1층 이하(공동주택 제외)에 기와 지붕이거나 지붕 재료 자료가 없으면 용도와 관계없이 한옥이다. 구조 글에 한식·한옥이 있으면 낱말 규칙보다 먼저다.
  if (c.hanokLike && c.koreanStyle) return { rule: '2h', list: [48] };
  for (const [word, index] of KEYWORD_RULES) if (text.includes(word)) return { rule: '2', list: [index], word };
  const { cls, floors: F, year: Y } = c;
  // 2h: 기와 지붕의 목구조 2층 이하는 용도와 관계없이 한옥이다(채택, 5.2는 단독주택만이었다).
  if (c.hanokLike) return { rule: '2h', list: [48] };
  // 2b: 대장의 구조가 벽돌·조적·연와이면 벽이 벽돌로 선다. 일부는 그 위에 타일·미장을 덧댔다(주택가 사진의 비율, PHOTO-EVIDENCE.md).
  if (BRICK_STRUCTURE.test(structureText(entry)) && F <= 5 && ['house', 'apartment', 'commerce', 'office', 'other', 'care'].includes(cls)) return { rule: '2b', list: Y < 1990 ? [0, 0, 0, 2, 2, 16, 15, 1, 27, 6] : [0, 0, 2, 14, 15, 16, 12, 26, 29, 22] };
  // 5w: 목조 2층은 한옥이 아니라 목조 건물이다(판자·미장 널벽).
  if (c.wood && (F === 2 || (F === 1 && !c.hanokLike)) && cls !== 'apartment') return { rule: (cls === 'commerce' ? '13w' : '5w') + (c.inferred ? 'i' : ''), list: [38, 6, 31, 20] };
  const suffix = c.inferred ? 'i' : '';
  const hit = (rule, list) => ({ rule: rule + suffix, list });
  if (cls === 'apartment' && F >= 10) {
    if (Y >= 1 && Y <= 1989) return hit('3', [46]);
    if (Y >= 2005) return hit('3', [47]);
    return hit('3', [9, 10, 11]);
  }
  // 4·5: 주택 계열. 5.2의 후보에 청량리 주택가 사진에서 센 비율(PHOTO-EVIDENCE.md)을 맞춰 칸을 늘렸다. 칸 수가 가중치다.
  if (cls === 'apartment') {
    if (Y < 1990) return hit('4', [0, 2, 0, 2, 27, 20, 6, 30]);
    if (Y <= 2001) return hit('4', [0, 2, 14, 15, 26, 26, 29, 30]);
    if (Y <= 2012) return hit('4', [14, 24, 29, 4, 22, 22, 26, 30]);
    return hit('4', [12, 13, 31, 24, 29, 22, 30, 19]);
  }
  if (cls === 'house') {
    if (c.block) return hit('5', [17, 18]);
    if (Y < 1982) return hit('5', [0, 0, 2, 2, 0, 6, 30, 17, 17, 1]);
    if (Y <= 1999) return hit('5', [0, 2, 15, 16, 0, 15, 26, 26, 29, 30]);
    if (Y <= 2012) return hit('5', [4, 14, 29, 29, 22, 22, 14, 26, 30, 28]);
    return hit('5', [12, 13, 19, 38, 29, 22, 31, 24]);
  }
  if (c.sub === 'amusement') return hit('10a', [29, 4, 29, 12, 1]);
  if (c.light && F <= 2) return hit('6', [34, 35, 8]);
  if (cls === 'transport') {
    if (c.sub === 'station') return hit('10s', [40, 40, 25, 32, 39]);
    if (c.sub === 'small') return hit('10e', [26, 1, 32, 20]);
  }
  if (c.sub === 'parking') return hit('7p', [19, 20, 37]);
  if (c.sub === 'garage') return hit('7g', [8, 19, 34]);
  if (cls === 'industrial') return hit('7', [8, 34, 35]);
  if (c.sub === 'university') return hit('8u', [22, 22, 24, 21, 0, 44, 22]);
  if (cls === 'education') return hit('8', F >= 6 ? [22, 44] : [45, 0, 22, 30]);
  if (cls === 'religion') return hit('9', [0, 22, 21, 16]);
  if (cls === 'culture' || cls === 'transport') return hit('10', [22, 32, 36, 42]);
  if (cls === 'care') return hit('11', [22, 32, 43, 29]);
  if (cls === 'office' && F >= 10) {
    if (Y === 0 || Y >= 2000) return hit('12', [39, 40, 41, 42]);
    if (Y < 1990) return hit('12', [43, 44, 23]);
    return hit('12', [22, 23, 25, 40]);
  }
  // 근린생활·판매·숙박·업무(10층 미만)·위락·방송. 갈래 밖의 용도도 같은 표를 쓴다(15).
  const rule = cls === 'other' ? '15' : '13';
  if (c.sub === 'lodging' && Y < 2005) return { rule: rule + 'l' + suffix, list: [49, 1, 0, 26] };
  // 7층까지의 상가: 벽돌을 뺀 앞 후보는 근거가 없었고 골목이 흰 타일과 낡은 콘크리트로 쏠렸다. 사진에서 본 벽돌·타일·석재를 함께 둔다(PHOTO-EVIDENCE.md).
  if (F <= 7) return { rule: rule + suffix, list: Y < 1990 ? [0, 0, 2, 16, 1, 1, 26, 27, 28, 3] : Y <= 1999 ? [0, 2, 14, 15, 1, 26, 28, 3, 22, 44] : Y <= 2009 ? [14, 2, 22, 22, 3, 24, 32, 43, 1, 7] : [12, 13, 14, 22, 25, 33, 36, 37, 19, 7, 5] };
  const lists = Y < 1990 ? [1, 26, 27, 20, 28] : Y <= 1999 ? [1, 3, 26, 44, 28] : Y <= 2009 ? [22, 3, 32, 43, 7] : [5, 25, 33, 36, 37, 12, 7];
  return { rule: rule + suffix, list: lists };
}

// 계열: 14번 투표가 정하는 것은 계열이고, 계열 안의 외벽은 건물마다 따로 고른다.
export const FAMILY_OF_FINISH = {
  brick: 'brick', 'long-brick': 'brick', stucco: 'stucco', 'stucco-line': 'stucco', tile: 'tile', mosaic: 'tile', terracotta: 'tile',
  concrete: 'concrete', block: 'concrete', stone: 'stone', 'stone-large': 'stone', 'stone-rough': 'stone',
  panel: 'metal', 'metal-cassette': 'metal', 'metal-rib': 'metal', louver: 'metal', glass: 'glass', 'glass-block': 'glass',
  tower: 'tower', hanok: 'hanok', wood: 'wood',
};
export const FAMILY_VARIANTS = {
  brick: [0, 2, 14, 15, 16, 12, 13], stucco: [4, 6, 29, 30, 31], tile: [1, 26, 27, 28, 43], concrete: [17, 18, 19, 20],
  stone: [3, 21, 22, 23, 24, 44], metal: [8, 32, 33, 34, 35, 37], glass: [5, 7, 39, 40, 41, 42], tower: [9, 10, 11], hanok: [48], wood: [38],
};

/** 14번: 자료가 모두 없는 건물. 60m 안에서 정해진 건물 여덟 채 가운데 층수 차가 2 이하인 것의 계열(마감 가족)을 투표로 정한다.
 * 세 채가 안 되면 null. 뽑는 것은 계열이고 외벽 번호는 건물이 따로 고른다. near: 가까운 순의 {family, floors}. */
export function neighbourVote(floors, near) {
  const usable = near.filter((n) => Math.abs(n.floors - floors) <= 2);
  if (usable.length < 3) return null;
  const count = new Map();
  for (const n of usable) count.set(n.family, (count.get(n.family) ?? 0) + 1);
  const top = Math.max(...count.values());
  return usable.find((n) => count.get(n.family) === top).family; // 비기면 가까운 쪽
}

export const NO_DATA_FALLBACK = { shops: [1, 26], none: [6, 17] };

// 마감 → 낡음 계수(7.3). 표에 없는 마감은 가장 가까운 재료로 둔다.
export const WEAR_FACTOR = {
  stucco: 1.2, 'stucco-line': 1.2, tower: 1.2, concrete: 1.1, block: 1.1, brick: 1.0, 'long-brick': 1.0, wood: 1.0, hanok: 1.0,
  panel: 0.9, 'metal-cassette': 0.9, 'metal-rib': 0.9, louver: 0.9, tile: 0.8, mosaic: 0.8, terracotta: 0.8,
  stone: 0.6, 'stone-rough': 0.6, 'stone-large': 0.6, glass: 0.3, 'glass-block': 0.3,
};
export const DIRT_FACTOR = { industrial: 1.2, commerce: 1.0, house: 0.9, apartment: 0.9, education: 0.7, office: 0.6, culture: 0.5, transport: 0.5, religion: 0.5, care: 0.6, other: 1.0 };
