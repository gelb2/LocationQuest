// 정본: [광고 소재 받기](../../../SKY-ADS-CANON.md#광고-소재-받기)
// 광고 플랫폼과 지도 사이의 중간 모듈. 업체 응답을 매체에 그릴 한 가지 모양(소재)으로 바꾼다.
// 지금은 저장소 안 시험 소재만 돌려준다. 외부 광고망은 부르지 않는다.

/** 업체별 비행선 판 배치(m): 메타모아 면 그림(2.61:1)은 39×15, 타겟픽 네이티브 320×50(6.4:1)은 64×10. */
export const airshipPanel = { metamoa: [39, 15], targetpick: [64, 10] };
/** 견인 플래카드: 130×43피트 배너(39.6×13.2m, 3:1). 가로 화면에서 노출이 세어지는 크기다. */
export const bannerPanel = [39.6, 13.2];

const testCreatives = {
  metamoa: 'test-metamoa-2.6x1.svg',
  targetpick: 'test-targetpick-6.4x1.svg',
  banner: 'test-banner-3x1.svg',
  // 지상 광고판(SKY-ADS-CANON.md 지상 광고판 자리): 전광판 16:9, 기둥 광고판 2:1, 쉘터 광고 상자 0.61:1, 광고탑 1:2, 미디어폴 9:16.
  screen: 'test-screen-16x9.svg',
  board: 'test-board-2x1.svg',
  shelter: 'test-shelter-0.6x1.svg',
  column: 'test-column-1x2.svg',
  // 미디어폴 인도 쪽 면: 세로 9:16(디지털 옥외광고 세로 화면 1080×1920).
  pole: 'test-pole-9x16.svg',
};
/** 지상 자리 종류마다 받는 소재 칸. */
export const groundSlot = { 'wall-screen': 'screen', 'roof-screen': 'screen', 'pole-screen': 'screen', 'pole-board': 'board', 'roof-board': 'board', 'roof-floor': 'board', shelter: 'shelter', column: 'column', 'media-pole': 'pole', 'media-pole-face': 'pole',
  'pole-screen-face': 'screen', 'pole-board-face': 'board', 'blade-screen': 'pole', 'blade-screen-face': 'pole', 'wall-cloth': 'column', 'plaza-cloth': 'board', balloon: 'column' };

/** 지상 광고판에 거는 그림. 판마다 가로세로비가 가장 가까운 그림을 건다. */
export const groundArt = base => [['screen', 16 / 9], ['board', 2], ['banner', 3], ['shelter', 512 / 832], ['column', .5], ['pole', 9 / 16]].map(([name, aspect]) => ({ name, aspect, src: base + 'ads/' + testCreatives[name] }));

let issued = 0;

/**
 * 시험 소재를 내준다. 업체 응답이 오면 이 자리에서 메타모아 `ad.faces[].image_url`·`ad.token`,
 * 타겟픽 네이티브 그림 주소·추적 주소를 같은 모양으로 바꾼다(research/billboard-ad-poc/adapters.mjs).
 * `slot`: 'airship' | 'banner' | 'screen' | 'board' | 'shelter' | 'column'. `provider`: 'metamoa' | 'targetpick'.
 * `panel`이 있으면 그 판 크기를 그대로 돌려준다(지상 자리마다 크기가 다르다).
 */
export function testCreative(base, slot, provider = 'metamoa', panel) {
  const file = slot === 'airship' ? testCreatives[provider] : testCreatives[slot];
  if (!file || !['metamoa', 'targetpick'].includes(provider)) throw new Error(`알 수 없는 광고 칸이나 업체입니다: ${slot} ${provider}`);
  return {
    provider, slot, kind: 'image', src: base + 'ads/' + file,
    // 업체 토큰 자리. 시험 소재는 이 지도 안에서만 쓰는 번호다.
    token: `test-${slot}-${++issued}`,
    panel: panel ?? (slot === 'banner' ? bannerPanel : airshipPanel[provider]),
    clickUrl: null, impressionUrls: [], viewableUrls: [],
  };
}
