// 정본: [기간제 직접 광고 시험](../../SKY-ADS-CANON.md#기간제-직접-광고-시험)
import { readFileSync } from 'node:fs';
import { nearestFormat } from '../../game-map/src/ads/art.js';
import { advertisers, adTurns, bannerPanel } from '../../game-map/src/ads/catalog.js';
import { skyAdsEnabled } from '../../game-map/src/ads/enabled.js';
import { formatNames } from '../../game-map/src/ads/sheet.js';
import { readSites } from '../../game-map/src/ads/sites.js';

export const cities = ['seoul', 'gwangju'];
export const modes = ['explore', 'battle'];
export const sizes = { banner: [2048, 683], screen: [1920, 1080], board: [2048, 1024] };

const groundSlots = [
  { name: 'digital-screen', id: '-19_0/wall-screen/0', source: 'screen/58', format: 'screen' },
  { name: 'printed-board', id: '-10_6/roof-board/1', source: 'permit/15124236/15', format: 'board' },
];
const groundFile = new URL('../../game-map/public/ads/seoul-ground-sites.json', import.meta.url);

export function inventory(city, data) {
  if (!cities.includes(city)) throw new RangeError('지원하는 도시는 seoul, gwangju입니다.');
  const bannerFormat = formatNames[nearestFormat(bannerPanel[0] / bannerPanel[1])];
  const banner = {
    name: 'plane-banner', ref: 'sky:transport+duster', format: 'banner', size: bannerPanel,
    status: bannerFormat === 'banner' ? 'supported' : 'changed',
    demo: 'rotation(' + advertisers.map(({ id }) => id).join(', ') + ')',
  };
  if (!skyAdsEnabled({ id: city })) {
    return [banner, ...groundSlots.map(({ name, format }) => ({ name, format, status: 'unsupported' }))];
  }

  // 지상 모듈과 같은 순서로 전부 배정해야 견본 자리에서도 기본 광고주가 같다.
  const targets = new Map(groundSlots.map(slot => [slot.id, slot]));
  const found = new Map(), turn = adTurns();
  for (const site of readSites(data ?? JSON.parse(readFileSync(groundFile, 'utf8')))) {
    const width = site.size[0] / (site.share ? site.share[1] - site.share[0] : 1);
    const index = nearestFormat(width / site.size[1]);
    const demo = advertisers[turn(site, index)].id;
    const slot = targets.get(site.id);
    if (!slot || site.source !== slot.source || site.share || formatNames[index] !== slot.format) continue;
    found.set(site.id, { name: slot.name, status: 'supported', ref: site.id, format: slot.format, size: site.size, demo });
  }
  return [banner, ...groundSlots.map(({ name, id, format }) => found.get(id) ?? { name, ref: id, format, status: 'changed' })];
}
