// 대조표의 글을 규칙이 쓰는 갈래로 바꾼다.

export const yearOf = (entry) => {
  const text = entry.approved?.use;
  const year = typeof text === 'string' ? Number.parseInt(text.slice(0, 4), 10) : 0;
  return Number.isFinite(year) && year > 0 ? year : 0;
};

/** 용도 글 → 갈래. 대장 용도 이름(제1종근린생활시설, 업무시설 …)의 낱말로 가른다. */
export function useClass(text) {
  if (!text) return null;
  if (/공동주택|아파트|연립|다세대|기숙사/.test(text)) return 'apartment';
  if (/단독주택|다가구|다중주택/.test(text)) return 'house';
  if (/공장|창고|자동차|위험물|주차|자원순환|분뇨|쓰레기/.test(text)) return 'industrial';
  if (/교육|수련|연구|학교|학원/.test(text)) return 'education';
  if (/종교/.test(text)) return 'religion';
  if (/문화|집회|관람|전시|도서관|박물관|공연|운동|체육|운수|철도|역사|터미널/.test(text)) return 'culture';
  if (/의료|병원|노유자|복지|요양/.test(text)) return 'care';
  if (/업무|공공|관공|사무|국방|군사|교정|발전|방송|통신/.test(text)) return /방송|통신/.test(text) ? 'commerce' : 'office';
  if (/근린|판매|숙박|위락|관광|소매|상가|음식|시장|장례|동물|식물|야영/.test(text)) return 'commerce';
  return 'other';
}

export const isHome = (cls) => cls === 'apartment' || cls === 'house';

/** 구조 글에서 낱말을 찾는다(구조 이름, 기타구조 원문, 자료별 값을 모두 본다). */
export function structureText(entry) {
  const s = entry.structure ?? {};
  const seen = (s.seen ?? []).map((row) => row[1]).filter((v) => typeof v === 'string');
  return [s.use, s.text, ...seen].filter(Boolean).join(' ');
}

export function useText(entry) {
  const u = entry.use ?? {};
  return [u.use, ...(u.seen ?? []).map((row) => row[1]).filter((v) => typeof v === 'string')].filter(Boolean).join(' ');
}

export const isWood = (entry) => /목/.test(entry.structure?.use ?? '') || /목구조|목조/.test(entry.structure?.text ?? '');
export const isLightSteel = (entry) => /경량철골|판넬|패널|강파이프|조립식|샌드위치/.test(structureText(entry));

/** 단지 이름: 대장 건물명(home_use로 버려진 이름도 포함) 또는 필지. */
export function complexNames(entry) {
  const names = new Set();
  if (entry.name?.use) names.add(entry.name.use);
  for (const row of entry.name?.seen ?? []) if ((row[0] === 'b' || row[0] === 'v') && typeof row[1] === 'string') names.add(row[1]);
  return [...names];
}

// OSM 벽 재료 → 마감(5.2의 1번)
export const OSM_FINISH = { brick: 'brick', concrete: 'concrete', glass: 'glass', stone: 'stone-large', metal: 'metal-cassette', wood: 'wood', plaster: 'stucco-line', stucco: 'stucco-line' };

const CSS = {
  white: '#ffffff', black: '#000000', grey: '#808080', gray: '#808080', red: '#ff0000', brown: '#a52a2a', beige: '#f5f5dc', yellow: '#ffff00',
  orange: '#ffa500', green: '#008000', blue: '#0000ff', silver: '#c0c0c0', tan: '#d2b48c', ivory: '#fffff0', cream: '#fffdd0', pink: '#ffc0cb',
  maroon: '#800000', khaki: '#f0e68c', lightgrey: '#d3d3d3', lightgray: '#d3d3d3', darkgrey: '#a9a9a9', darkgray: '#a9a9a9', sandybrown: '#f4a460',
};

/** `#rgb`, `#rrggbb`, 영어 색 이름 → `#rrggbb`. 읽지 못하면 null. */
export function parseColor(text) {
  if (typeof text !== 'string') return null;
  const t = text.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(t)) return t;
  if (/^#[0-9a-f]{3}$/.test(t)) return `#${[...t.slice(1)].map((c) => c + c).join('')}`;
  return CSS[t] ?? null;
}

/** OSM의 지붕 색 가운데 칠할 수 있는 값. 색 이름과 채도가 끝까지 찬 값은 지붕을 보고 잰 색이 아니라 종류를 적은 것이므로 null. */
export function paintedRoof(text) {
  const color = parseColor(text);
  if (!color || !text.trim().startsWith('#')) return null;
  const parts = rgb(color);
  return Math.min(...parts) === 0 && Math.max(...parts) > 0 ? null : color;
}

export function rgb(hex) { return [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)); }

export function namesOf(entry) {
  return [entry.name?.use, ...(entry.name?.seen ?? []).map((row) => row[1])].filter((v) => typeof v === 'string').join(' ');
}

/** 운수·자동차·숙박·대학의 갈래. 역사(station), 역 출입구·역무(small), 차고(garage), 주차장(parking), 숙박(lodging), 대학(university). 해당 없으면 null. */
export function subKind(entry, cls, floors, areaM2) {
  const use = entry.use?.use ?? '';
  const names = namesOf(entry);
  if (cls === 'house' || cls === 'apartment') return null;
  if (/주차/.test(use) || /주차/.test(names)) return 'parking';
  if (/차고|정비|세차|주유|버스|택시|차량기지|검차/.test(names)) return 'garage';
  if (/자동차/.test(use)) return 'parking';
  if (/운수/.test(use) || /역사$|[가-힣]역$|터미널|환승|철도/.test(names)) return areaM2 >= 800 || floors >= 3 ? 'station' : 'small';
  if (cls === 'education' && /대학교|대학원|캠퍼스|대학$/.test(names) && !/초등|중학|고등|유치원|부설/.test(names)) return 'university';
  if (/숙박/.test(use) || /호텔|모텔|여관|여인숙/.test(names)) return 'lodging';
  return null;
}

function toHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min, s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function fromHsl([h, s, l]) {
  const f = (n) => { const k = (n + h / 30) % 12; return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return `#${[f(0), f(8), f(4)].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`;
}

/** 같은 외벽 번호라도 건물마다 색을 조금 달리한다: 색상 ±5도, 채도 ×0.9~1.1, 밝기 ×0.94~1.06. n은 건물마다 다른 수. */
export function jitterColor(hex, n) {
  const [h, s, l] = toHsl(rgb(hex));
  const a = (n % 11) / 10, b = ((n >>> 4) % 11) / 10, c = ((n >>> 8) % 11) / 10;
  return fromHsl([(h + (a - 0.5) * 10 + 360) % 360, Math.min(1, s * (0.9 + b * 0.2)), Math.min(0.97, Math.max(0.03, l * (0.94 + c * 0.12)))]);
}

// tourism=attraction은 관광 명소라는 뜻이다. 서울에서는 궁궐·종묘·시장이 이 태그를 쓰므로 놀이시설로 읽지 않는다.
const VENUE_TAG = /theme_park|water_park|amusement|miniature_golf|zoo|aquarium/;
const VENUE_KO = /유원지|놀이|테마파크|어드벤처|동물원|수족관/;

/** 놀이시설 구역(대조표 `x.venue` = 건물이 든 OSM 이름 있는 면의 tourism·leisure 태그, `x.planning` 이름, `x.pois`)에 든 건물이면 구역 이름. 박물관·미술관 면과 놀이터는 아니다. 없으면 null. */
export function venueOf(entry) {
  for (const v of entry.x?.venue ?? []) {
    if (VENUE_TAG.test(v.kind ?? '')) return { name: v.name ?? null };
    if (!/museum|gallery|playground/.test(v.kind ?? '') && VENUE_KO.test(v.name ?? '')) return { name: v.name ?? null };
  }
  for (const p of [...(entry.x?.planning ?? []), ...(entry.x?.pois ?? [])]) {
    if (VENUE_KO.test(`${p.kind ?? ''} ${p.name ?? ''}`)) return { name: null };
  }
  return null;
}

/** 놀이시설 건물의 종류: 면적 400㎡ 이상 승강장, 60㎡ 이상이고 높이 9m 미만 상점 지붕 건물, 60㎡ 미만 키오스크, 나머지 전시·공연. */
export function amusementTier(areaM2, heightM) {
  if (areaM2 >= 400) return 'platform';
  if (areaM2 >= 60 && (heightM ?? 0) < 9) return 'shop';
  if (areaM2 < 60) return 'kiosk';
  return 'hall';
}
