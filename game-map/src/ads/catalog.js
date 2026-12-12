// 정본: [광고 소재 받기](../../../SKY-ADS-CANON.md#광고-소재-받기)
// 광고 플랫폼과 지도 사이의 중간 모듈. 업체 응답을 매체에 그릴 한 가지 모양(소재)으로 바꾼다.
// 지금은 저장소 안 시험 소재만 돌려준다. 외부 광고망은 부르지 않는다.

/** 업체별 비행선 판 배치(m): 메타모아 면 그림(2.61:1)은 39×15, 타겟픽 네이티브 320×50(6.4:1)은 64×10. */
export const airshipPanel = { metamoa: [39, 15], targetpick: [64, 10] };
/** 견인 플래카드: 30×90피트 배너(27.4×9.1m, 3:1). */
export const bannerPanel = [27.4, 9.1];

const testCreatives = {
  metamoa: 'test-metamoa-2.6x1.svg',
  targetpick: 'test-targetpick-6.4x1.svg',
  banner: 'test-banner-3x1.svg',
};

let issued = 0;

/**
 * 시험 소재를 내준다. 업체 응답이 오면 이 자리에서 메타모아 `ad.faces[].image_url`·`ad.token`,
 * 타겟픽 네이티브 그림 주소·추적 주소를 같은 모양으로 바꾼다(research/billboard-ad-poc/adapters.mjs).
 * `slot`: 'airship' | 'banner'. `provider`: 'metamoa' | 'targetpick'.
 */
export function testCreative(base, slot, provider = 'metamoa') {
  const file = slot === 'banner' ? testCreatives.banner : testCreatives[provider];
  if (!file) throw new Error('알 수 없는 광고 업체입니다: ' + provider);
  return {
    provider, slot, kind: 'image', src: base + 'ads/' + file,
    // 업체 토큰 자리. 시험 소재는 이 지도 안에서만 쓰는 번호다.
    token: `test-${slot}-${++issued}`,
    panel: slot === 'banner' ? bannerPanel : airshipPanel[provider],
    clickUrl: null, impressionUrls: [], viewableUrls: [],
  };
}
