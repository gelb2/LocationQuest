// 정본: [기간제 직접 광고 시험](../../SKY-ADS-CANON.md#기간제-직접-광고-시험)
import { readFileSync } from 'node:fs';
import { nearestFormat } from '../../game-map/src/ads/art.js';
import { advertisers, adTurns, bannerPanel } from '../../game-map/src/ads/catalog.js';
import { skyAdsEnabled } from '../../game-map/src/ads/enabled.js';
import { formatNames } from '../../game-map/src/ads/sheet.js';
import { readSites } from '../../game-map/src/ads/sites.js';

export const cities = ['seoul', 'gwangju'];
export const modes = ['explore', 'battle'];
export const sizes = { banner: [2048, 683], screen: [1920, 1080], pole: [1080, 1920], board: [2048, 1024] };

const groundSlots = [
  { name: 'digital-screen', id: '-19_0/wall-screen/0', format: 'screen' },
  { name: 'printed-board', id: '-10_6/roof-board/1', format: 'board' },
];
const groundFile = new URL('../../game-map/public/ads/seoul-ground-sites.json', import.meta.url);

const screens = new Set(['wall-screen', 'roof-screen', 'pole-screen', 'pole-screen-face', 'media-pole', 'media-pole-face', 'blade-screen', 'blade-screen-face']);
const boards = new Set(['roof-board', 'pole-board', 'pole-board-face']);

export function seoulFaces(data = JSON.parse(readFileSync(groundFile, 'utf8'))) {
  // 지상 모듈과 같은 순서로 전부 배정해야 견본 자리에서도 기본 광고주가 같다.
  const turn = adTurns();
  return readSites(data).map(site => {
    const width = site.size[0] / (site.share ? site.share[1] - site.share[0] : 1);
    const index = nearestFormat(width / site.size[1]), format = formatNames[index];
    const demo = advertisers[turn(site, index)].id;
    const name = screens.has(site.kind) ? 'digital-screen' : boards.has(site.kind) ? 'printed-board' : undefined;
    const compatible = name === 'digital-screen' ? format === 'screen' || format === 'pole' : name === 'printed-board' && format === 'board';
    return { ...site, format, demo, name, selectable: !site.share && compatible };
  });
}

export function summarizeGround(faces = seoulFaces()) {
  const groups = new Map(), ads = new Set();
  const selectableByMedia = { 'digital-screen': 0, 'printed-board': 0 };
  for (const { kind, format, share, source, id, name, selectable } of faces) {
    const key = kind + '/' + format, identity = share ? 'wrap:' + source : id;
    if (!groups.has(key)) groups.set(key, { kind, format, faces: 0, wrappedFaces: 0, ads: new Set(), selectable: 0, example: '' });
    const group = groups.get(key);
    group.faces++;
    if (share) group.wrappedFaces++;
    group.ads.add(identity);
    ads.add(identity);
    if (selectable) {
      selectableByMedia[name]++;
      group.selectable++;
      if (!group.example) group.example = id;
    }
  }
  return {
    faces: faces.length, ads: ads.size, selectableByMedia,
    groups: [...groups.values()].map(group => ({ ...group, ads: group.ads.size })),
  };
}

function placement({ id, name, format, size, demo, selectable, source, at, facing, slope, building }) {
  return {
    key: id, name, ref: id, status: selectable ? 'supported' : 'changed', format, size, demo,
    fingerprint: { source, at, facing, slope, size, building: building ?? null },
  };
}

export function selectGround(id, faces = seoulFaces()) {
  const site = faces.find(face => face.id === id && face.name);
  if (!site) throw new RangeError('서울의 전광판·인쇄판 자리 ID를 --inventory에서 확인하세요.');
  return placement(site);
}

export function inventory(city, data) {
  if (!cities.includes(city)) throw new RangeError('지원하는 도시는 seoul, gwangju입니다.');
  const bannerFormat = formatNames[nearestFormat(bannerPanel[0] / bannerPanel[1])];
  const banner = {
    key: 'plane-banner', name: 'plane-banner', ref: 'sky:transport+duster', format: 'banner', size: bannerPanel,
    status: bannerFormat === 'banner' ? 'supported' : 'changed',
    demo: 'rotation(' + advertisers.map(({ id }) => id).join(', ') + ')',
  };
  if (!skyAdsEnabled({ id: city })) {
    return [banner, ...groundSlots.map(({ id, name, format }) => ({ key: id, name, format, status: 'unsupported' }))];
  }

  const faces = seoulFaces(data);
  return [banner, ...groundSlots.map(({ name, id, format }) => {
    const site = faces.find(face => face.id === id);
    return site ? placement(site) : { key: id, name, ref: id, format, status: 'changed' };
  })];
}
