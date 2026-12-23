export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mix = (a, b, t) => a + (b - a) * t;
export const ease = t => { t = clamp(t); return t * t * (3 - 2 * t); };
/** 높은 곳에서 좁은 화각으로 비스듬히 내려다본다. az 는 카메라가 선 방위(북 0, 동 90), pitch 는 내려다보는 각도, width 는 화면 가운데에 담기는 폭(m), far 는 거리(m). */
export function iso([x, y, z], az, pitch, width, far = 300) {
  const a = az * Math.PI / 180, h = pitch * Math.PI / 180, flat = Math.cos(h) * far;
  return { eye: [x + Math.sin(a) * flat, y + Math.sin(h) * far, z - Math.cos(a) * flat], look: [x, y, z], fov: 2 * Math.atan(width * 9 / 32 / far) * 180 / Math.PI, aim: [x, y, z] };
}
