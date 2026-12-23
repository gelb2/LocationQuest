// 정본: [해상도](../../../design/RENDERING-STRATEGY-CANON.md#해상도)
/** 그리는 그림의 상한(긴 변, 짧은 변). 가로로 들든 세로로 들든 같다. */
const long = 1920, short = 1080;

/** 기기마다 정한 배율. 플레이하는 동안 바꾸지 않는다. 아이패드의 Safari 는 맥으로 알리므로 손가락을 몇 개 받는지로 가린다. */
export function deviceScale({ userAgent = '', platform = '', maxTouchPoints = 0 } = globalThis.navigator ?? {}) {
  if (/iPhone/.test(userAgent) || platform === 'iPhone') return .5;
  return /iPad/.test(userAgent) || platform === 'MacIntel' && maxTouchPoints > 1 ? .8 : 1;
}

/** 화면 한 점에 그리는 화소 수. */
export function drawRatio(width, height, { sharp = globalThis.devicePixelRatio || 1, scale = deviceScale() } = {}) {
  return Math.min(sharp, long / Math.max(width, height), short / Math.min(width, height)) * scale;
}
