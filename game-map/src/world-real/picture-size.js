// 정본: [기기별 그림 크기](../../../design/RENDERING-STRATEGY-CANON.md#기기별-그림-크기)
/** 화면을 여는 기기의 등급. 아이패드의 Safari 는 맥으로 알리므로 손가락을 몇 개 받는지로 가린다. 마우스나 트랙패드를 이은 아이패드와 안드로이드는 손가락 입력이 아니라고 답해도 터치 기기다. */
export function deviceTier({ matchMedia, navigator, screen } = globalThis) {
  const mobile = navigator?.maxTouchPoints > 1 && (/^(Mac|iPad|iPhone|iPod)/.test(navigator.platform) || /Android/.test(navigator.userAgent));
  if (!mobile && !matchMedia?.('(pointer: coarse)').matches) return 'desktop';
  return navigator?.platform === 'MacIntel' && navigator.maxTouchPoints > 1 || Math.min(screen?.width || 0, screen?.height || 0) >= 600 ? 'tablet' : 'phone';
}
export const tier = deviceTier();
export const touch = tier !== 'desktop';

/** 그래픽 칩을 고르는 설정. 칩이 둘인 노트북만 빠른 쪽을 고르게 한다. 2026-12-24 아이폰 에어(iOS 27.2.1)의 Safari 는 `high-performance` 로 만든 연결을 만들자마자 끊었고, 같은 때 `default` 와 `low-power` 는 정상이었다. */
export const graphicsChip = touch ? 'default' : 'high-performance';

/** 등급마다 다른 크기: 이름판 그림의 비율, 적 유닛의 색과 표면 그림 한 변. 마감재 파일의 크기는 빌드(tools/pack-pictures.mjs)가 `finish` 로 정한다. */
export const pictureSizes = {
  desktop: { print: 1, unit: [1120, 320] },
  tablet: { print: .75, unit: [608, 192], finish: 512 },
  phone: { print: .5, unit: [608, 192], finish: 256 },
};
export const sizes = pictureSizes[tier];

/** 터치 기기는 작은 지도의 도로 그림을 가로세로 반으로 줄인다. */
export const pictureRatio = touch ? .5 : 1;

/** 다 그린 뒤 픽셀을 바로 꺼내 GPU 에 올릴 캔버스. 페이지 메모리에 그리므로 꺼낼 때 GPU 를 기다리지 않는다. */
export const paper = canvas => canvas.getContext('2d', { willReadFrequently: true });
