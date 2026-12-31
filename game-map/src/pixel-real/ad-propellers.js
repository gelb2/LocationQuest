// 정본: [2D 지도 광고](../../../SKY-ADS-CANON.md#2d-지도-광고)
import { adPropellerAngle, adPropellers } from '../ads/propellers.js';
import { rise } from '../mapped/pixel-projection.js';

/** 캔버스는 기체의 진행 방향으로 돌아 있다. 3D 모형과 같은 순서로 기울이고 지도의 높이를 반영한다.
 * 화면에서 오른쪽이 기수, 아래쪽이 오른쪽 날개다. 회전축·날 끝은 모두 기체의 원점에서 잰다. */
export function drawPropellers(ctx, kind, flight, seconds, metres) {
  const rotors = adPropellers[kind];
  if (!rotors || rotors.radius * 2 < 4 * metres) return;
  const { radius, hubs, blades } = rotors, turn = 2 * Math.PI / blades;
  const { pitch, yaw, bank } = flight;
  const c = Math.cos(pitch), s = Math.sin(pitch), roll = Math.sin(bank), level = Math.cos(bank);
  // 기체의 로컬 X, Y, Z 단위 벡터가 기수 방향(u)과 오른쪽 날개 방향(v)으로 보이는 길이.
  const along = rise * Math.cos(yaw), across = rise * Math.sin(yaw);
  const up = along * c - s, side = across * c;
  const xu = roll * up, xv = level + roll * side, yu = level * up, yv = level * side - roll;
  const zu = -c - along * s, zv = -across * s;
  const tip = Math.max(1, .38 / metres);
  ctx.strokeStyle = '#1b2833';
  ctx.lineWidth = Math.max(.75, .22 / metres);
  ctx.beginPath();
  for (const [x, y, z] of hubs) {
    const u = (x * xu + y * yu + z * zu) / metres, v = (x * xv + y * yv + z * zv) / metres;
    if (kind === 'transport') {
      // 주날개와 회전축 사이의 엔진 덮개.
      ctx.fillStyle = '#55646b';
      ctx.fillRect(0, v - .8 / metres, u, 1.6 / metres);
    }
    ctx.fillStyle = '#ffd575';
    const angle = adPropellerAngle(kind, seconds, x);
    for (let blade = 0; blade < blades; blade++) {
      const phase = angle + turn * blade;
      const dx = -Math.sin(phase) * radius / metres, dy = Math.cos(phase) * radius / metres;
      const endU = u + dx * xu + dy * yu, endV = v + dx * xv + dy * yv;
      ctx.moveTo(u, v);
      ctx.lineTo(endU, endV);
      ctx.fillRect(endU - tip / 2, endV - tip / 2, tip, tip);
    }
  }
  ctx.stroke();
}
