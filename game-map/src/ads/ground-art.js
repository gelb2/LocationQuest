// 정본: [아르고스 광고 시안](../../../SKY-ADS-CANON.md#아르고스-광고-시안)
/** 두 지도 모두 자리 파일 순서대로 호출해 광고주와 소재 번호를 맞춘다. */
import { argosKindOf, argosVariant } from './argos-ci.js';
import { adTurns, advertisers } from './catalog.js';
import { nearestFormat } from './sheet.js';

export const argosAdvertiser = advertisers.findIndex(ad => ad.id === 'argos');
export const wholeAspect = site => site.size[0] / (site.share ? site.share[1] - site.share[0] : 1) / site.size[1];

export function groundArt() {
  const turn = adTurns(), used = new Map();
  return (site, output = {}) => {
    const shape = nearestFormat(wholeAspect(site));
    const layer = turn(site, shape);
    let variant = 0;
    if (argosKindOf(site.kind)) {
      if (layer === argosAdvertiser) {
        const count = used.get(site.kind) ?? 0;
        variant = argosVariant(count);
        used.set(site.kind, count + 1);
      } else {
        variant = argosVariant(site.id);
      }
    }
    output.shape = shape;
    output.layer = layer;
    output.variant = variant;
    return output;
  };
}
