// 정본: [아르고스 광고 시안](../../../SKY-ADS-CANON.md#아르고스-광고-시안)
import { hashId } from '../mapped/spatial.js';

const products = ['os', 'enterprise', 'autonomous', 'defense', 'cloud', 'pro'];
const regular = (alternate = false) => products.map((id, product) => ({
  id, product, dark: Boolean(product % 2) !== alternate, red: false,
}));

// 원본의 혼합 바탕 → 같은 문안의 반대 바탕 → Cloud와 Pro의 빨간 경고 두 바탕.
export const argosVariants = [
  ...regular(), ...regular(true),
  ...[4, 5].flatMap(product => [false, true].map(dark => ({ id: products[product], product, dark, red: true }))),
];

export const argosAtlasSize = 1536;
export const argosPadding = 6;
export const argosLayouts = {
  banner: { width: 288, height: 96, across: 5, top: 0 },
  screen: { width: 256, height: 144, across: 5, top: 432 },
  poster: { width: 144, height: 216, across: 9, top: 1056 },
};
export const argosKinds = Object.keys(argosLayouts);

export function argosVariant(seed) {
  const number = typeof seed === 'number' ? seed : hashId(seed);
  return number % argosVariants.length;
}

export function argosCreative(kind, variant) {
  const { width, height, across, top } = argosLayouts[kind];
  const rim = argosPadding;
  return {
    x: (variant % across) * (width + 2 * rim) + rim,
    y: top + Math.floor(variant / across) * (height + 2 * rim) + rim,
    width, height,
  };
}

export function argosTextureUrl(base, small = false) {
  return base + (small ? 'ads/argos-ci-phone.webp' : 'ads/argos-ci.webp');
}

// 그림을 자르지 않고 넣으면 두 비율의 기하평균에서 여백이 같다.
const ratio = ({ width, height }) => width / height;
const startScreen = Math.sqrt(ratio(argosLayouts.poster) * ratio(argosLayouts.screen));
const startBanner = Math.sqrt(ratio(argosLayouts.screen) * ratio(argosLayouts.banner));

/** 판 전체의 비율에 맞춰 여백이 가장 작은 원본을 고른다. */
export function argosKindOf(aspect) {
  if (aspect < startScreen) return 'poster';
  return aspect < startBanner ? 'screen' : 'banner';
}
