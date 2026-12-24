export function groundSampler(grid) {
  return (x, z) => {
    const u = Math.max(0, Math.min(grid.cols - 1, (x - grid.origin[0]) / grid.pitch));
    const v = Math.max(0, Math.min(grid.rows - 1, (z - grid.origin[1]) / grid.pitch));
    const col = Math.min(grid.cols - 2, Math.floor(u));
    const row = Math.min(grid.rows - 2, Math.floor(v));
    const offset = row * grid.cols + col;
    const a = u - col;
    const b = v - row;
    const height = grid.heights;
    const nw=height[offset], ne=height[offset+1], sw=height[offset+grid.cols], se=height[offset+grid.cols+1];
    return a+b <= 1 ? nw+a*(ne-nw)+b*(sw-nw) : se+(1-a)*(sw-se)+(1-b)*(ne-se);
  };
}

/** Whether a point lies in the box [west, north, east, south] of a region's frame. */
export const within = ([west, north, east, south], [x, z]) => x >= west && x <= east && z >= north && z <= south;

export const hashId = id => hashMore(2166136261, id);
/** `hash` 뒤에 글을 이어 붙인 값. `hashId(a + b)` 는 `hashMore(hashId(a), b)` 와 같아, 앞이 같은 열쇠를 셀 때 글을 잇지 않는다.
 * 글자 반복자는 글자마다 객체를 만들어 색인으로 돈다. */
export function hashMore(hash, text) {
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    hash = Math.imul(hash ^ code, 16777619);
    // 두 칸짜리 글자는 앞 칸만 센다.
    if (code >= 0xd800 && code < 0xdc00 && (text.charCodeAt(i + 1) & 0xfc00) === 0xdc00) i++;
  }
  return hash >>> 0;
}
/** `hashMore(hash, String(value))` 와 같다. `value` 는 0 이상의 정수다. */
export function hashNumber(hash, value) {
  if (value >= 10) hash = hashNumber(hash, value / 10 | 0);
  return Math.imul(hash ^ 48 + value % 10, 16777619) >>> 0;
}

export function treeForm(tree) {
  const hash = hashId(tree.id);
  const variant = (hash >>> 8) % 4;
  return { variant, height: 4.5 + (hash % 54) / 10, radius: 1.65 + ((hash >>> 22) % 25) / 12 };
}

/** Apartment towers stand among lawns and trees. */
export const isTower = item => item.role === 'apartments' && item.heightM > 24;

/** Picks an exterior from the registered use, structure, floors and year. The finish itself is a display estimate. */
export function buildingStyle({ id, role, point = [0, 0], use = '', structure = '', floors = 1, year = 0 }) {
  const pick = list => list[hashId(id) % list.length];
  // The towers of one estate share their colours.
  if (role === 'apartments' && (floors >= 10 || !use)) return 9 + hashId(point.map(value => Math.floor(value / 260)).join()) % 3;
  if (role === 'parking' || /주차|자동차|창고|공장/.test(use)) return 8;
  if (role === 'hospital') return 3;
  if (/철골|판넬/.test(structure) && floors <= 2 && !/철근/.test(structure)) return 8;
  if (/단독주택/.test(use)) {
    if (year >= 2003) return pick([4, 3, 4, 2]);
    if (/블[럭록]|목/.test(structure) || (year && year < 1982)) return pick([6, 6, 0]);
    return pick([0, 2, 0, 1]);
  }
  if (/공동주택/.test(use)) return year >= 2005 ? pick([4, 3, 4]) : pick([0, 2, 1]);
  if (/근린|업무|판매|의료|숙박|교육|종교|문화/.test(use)) {
    if (year >= 2010 && floors >= 4) return pick([5, 7, 3]);
    if (year >= 1998) return pick([3, 1, 7, 4]);
    return pick([1, 2, 1, 0, 6]);
  }
  return pick([6, 1, 8, 2]);
}

export const districtPalette = [
  { facade: '#9c5f48', roof: '#5f8a66', trim: '#cbb79a', pattern: 'brick', frame: '#e6e3da' },
  { facade: '#c6bfac', roof: '#67896c', trim: '#a89f8b', pattern: 'tile', frame: '#4b504e' },
  { facade: '#80503f', roof: '#6f7a70', trim: '#b79f86', pattern: 'brick', frame: '#dcd9cf' },
  { facade: '#a7a59f', roof: '#7d807b', trim: '#8b8983', pattern: 'stone', frame: '#33393b' },
  { facade: '#dcd6c8', roof: '#8b8e88', trim: '#b9a78b', pattern: 'stucco', frame: '#3c4244' },
  { facade: '#59626a', roof: '#83878a', trim: '#3f474d', pattern: 'glass', frame: '#2a3034' },
  { facade: '#b3a88f', roof: '#7f8b77', trim: '#93876f', pattern: 'stucco', frame: '#7d6a50' },
  { facade: '#cfd2cf', roof: '#8d918f', trim: '#7f9299', pattern: 'glass', frame: '#4c5c63' },
  { facade: '#aab4b8', roof: '#6d7f8a', trim: '#7d898e', pattern: 'panel', frame: '#59646a' },
  { facade: '#dcd7c9', roof: '#8f938f', trim: '#c5beae', pattern: 'tower', accent: '#b39a7c', frame: '#59605f' },
  { facade: '#d6d8d6', roof: '#878c8e', trim: '#bcc2c3', pattern: 'tower', accent: '#7d929b', frame: '#4d575b' },
  { facade: '#e0dcd2', roof: '#8b8f88', trim: '#c9c4b5', pattern: 'tower', accent: '#8a8f7c', frame: '#555b58' },
];
