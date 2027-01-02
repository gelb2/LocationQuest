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

/** 등급마다 다른 크기. `print` 는 이름판 그림의 비율이고, 나머지는 그림 한 변의 픽셀이다: 플레이어 전차와 호위전차의 장갑과 궤도, 건물 외벽과 창의 색, 창의 거칠기와 불빛, 성벽 돌, 부서진 적의 잔해, 적 유닛의 색과 표면, 가지 하나의 잎, 먼 나무 한 칸, 도로 글자 한 칸, 먼지 한 장, 전차의 붉은 렌즈와 후광, 강하 상자의 글자, 먼 땅, 원 밖 길 그림(`road`, plan-roads.js). 마감재(`finish`), 땅·콘크리트·잔디 사진(`photo` 는 원본의 비율), 먼 땅(`far`) 파일은 빌드(tools/pack-pictures.mjs)가 이 크기로 만든다. */
export const pictureSizes = {
  desktop: { print: 1, unit: [1120, 320], armor: 512, track: 256, wall: 512, pane: 256, stone: 1024, wreck: 512, leaf: 256, tree: 128, glyph: 128, cloud: 256, lens: 256, halo: 128, stencil: 512, photo: 1, far: 2048, road: 512 },
  tablet: { print: .75, unit: [608, 192], finish: 384, armor: 384, track: 192, wall: 384, pane: 192, stone: 768, wreck: 384, leaf: 192, tree: 104, glyph: 96, cloud: 192, lens: 192, halo: 96, stencil: 384, photo: .75, far: 1536, road: 512 },
  phone: { print: .5, unit: [448, 128], finish: 256, armor: 256, track: 128, wall: 256, pane: 128, stone: 512, wreck: 256, leaf: 128, tree: 80, glyph: 64, cloud: 128, lens: 128, halo: 64, stencil: 256, photo: .5, far: 1024, road: 256 },
};
export const sizes = pictureSizes[tier];

/** 터치 기기는 작은 지도의 도로 그림을 가로세로 반으로 줄인다. */
export const pictureRatio = touch ? .5 : 1;

/** 다 그린 뒤 픽셀을 바로 꺼내 GPU 에 올릴 캔버스. 페이지 메모리에 그리므로 꺼낼 때 GPU 를 기다리지 않는다. */
export const paper = canvas => canvas.getContext('2d', { willReadFrequently: true });
