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
    const aspect = wholeAspect(site), shape = nearestFormat(aspect);
    const layer = turn(site, shape);
    let variant = 0;
    // 모서리를 돌아가는 판도 하나의 문안이다. 옆면이 몇 개인지에 따라 그림을 바꾸지 않는다.
    if (site.share) variant = argosVariant(site.source);
    else if (layer === argosAdvertiser) {
      // 가로로 긴 판은 여러 종류에 조금씩 흩어져 있어 하나의 순번을 쓴다.
      const key = argosKindOf(aspect) === 'banner' ? 'banner' : site.kind;
      const count = used.get(key) ?? 0;
      variant = argosVariant(count);
      used.set(key, count + 1);
    }
    output.shape = shape;
    output.layer = layer;
    output.variant = variant;
    return output;
  };
}
