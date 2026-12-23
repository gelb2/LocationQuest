// 정본: [무장고](../../../design/BATTLE-CANON.md#무장고)
// 붉은 광학부의 맥동. 전투의 한 걸음(frame.js)과 무장고의 대기 연출이 같은 값을 쓴다.
import { shtoraHalo, shtoraLensMat, shtoraLight } from './hull.js';

export function pulseShtora(ts) {
  const irPulse = 1.48 + Math.sin(ts * 0.0026) * 0.18 + Math.sin(ts * 0.0113) * 0.04;
  shtoraLensMat.emissiveIntensity = irPulse;
  shtoraHalo.material.opacity = 0.38 + (irPulse - 1.26) * 0.36;
  shtoraLight.intensity = 1.8 + (irPulse - 1.26) * 1.3;
}
