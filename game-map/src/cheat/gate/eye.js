// 정본: [치트 검증판](../../../../design/BATTLE-CANON.md#치트-검증판)
// 게임이 듣는 손가락 사건으로 시점을 옮기고 지면과 단추를 누른다. 거리와 각의 셈은 게임의 식(input/pointer.js)이 한다.
import { late } from '../../../../game-mode/src/late.js';
import { boxOf, screenHeight, screenTurn, screenWidth } from '../../../../game-mode/src/landscape.js';

// 두 손가락을 1px 옮길 때 게임이 도는 각(라디안).
const turnRate = .0065, tiltRate = .0055, narrow = 44, wide = 900, spread = 150;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

/** 돌린 화면의 좌표를 브라우저 창의 좌표로 되돌린다. landscape.js 의 turnX·turnY 를 거꾸로 푼 것이다. */
export function untouched(turn, x, y, width, height) {
  return turn > 0 ? [width - y, x] : turn < 0 ? [y, height - x] : [x, y];
}

/** 목표까지 한 장에 갈 만큼만 옮긴 시점. 거리는 곱으로, 각은 합으로 간다. */
export function nearer(now, goal, dt, rate = { zoom: 6, tilt: 3 }) {
  const zoom = rate.zoom * dt, tilt = rate.tilt * dt;
  return {
    dist: now.dist * Math.exp(clamp(Math.log(goal.dist / now.dist), -zoom, zoom)),
    pitch: now.pitch + clamp(goal.pitch - now.pitch, -tilt, tilt),
  };
}

export function openEye(canvas, lifetime) {
  const fingers = [{ id: 7101, x: 0, y: 0 }, { id: 7102, x: 0, y: 0 }], tip = { id: 7103, x: 0, y: 0 };
  let held = false;
  function send(type, finger) {
    const [clientX, clientY] = untouched(screenTurn(), finger.x, finger.y, innerWidth, innerHeight);
    canvas.dispatchEvent(new PointerEvent(type, { pointerId: finger.id, pointerType: 'touch', isPrimary: finger !== fingers[1], button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1, clientX, clientY, bubbles: true, cancelable: true }));
  }
  function letGo() {
    if (!held) return;
    held = false;
    for (const finger of fingers) send('pointerup', finger);
  }
  function grip(gap) {
    letGo();
    const x = screenWidth() / 2, y = screenHeight() / 2;
    fingers[0].x = x - gap / 2; fingers[1].x = x + gap / 2;
    fingers[0].y = fingers[1].y = y;
    for (const finger of fingers) send('pointerdown', finger);
    held = true;
  }
  lifetime.defer(letGo);
  return {
    /** 두 손가락을 벌리고 옮겨 이 거리·각·방향으로 간다. 손가락이 너무 멀어지면 떼었다가 다시 짚는다. */
    aim(dist, pitch, yaw) {
      if (!held) grip(spread);
      let gap = fingers[1].x - fingers[0].x, next = gap * late.tgtDist / dist;
      const middle = (fingers[0].x + fingers[1].x) / 2, far = Math.abs(middle - screenWidth() / 2) > 400 || Math.abs(fingers[0].y - screenHeight() / 2) > 300;
      if (far || next < narrow || next > wide) { grip(next < narrow ? 500 : next > wide ? 60 : spread); gap = fingers[1].x - fingers[0].x; next = clamp(gap * late.tgtDist / dist, narrow, wide); }
      const x = (fingers[0].x + fingers[1].x) / 2 - (yaw - late.tgtYaw) / turnRate, y = fingers[0].y + (pitch - late.tgtPitch) / tiltRate;
      fingers[0].x = x - next / 2; fingers[1].x = x + next / 2;
      fingers[0].y = fingers[1].y = y;
      for (const finger of fingers) send('pointermove', finger);
    },
    letGo,
    /** 화면의 한 점(-1~1)을 짧게 누른다. */
    tap(x, y) {
      letGo();
      const box = boxOf(canvas);
      tip.x = box.left + (x + 1) / 2 * box.width; tip.y = box.top + (1 - y) / 2 * box.height;
      send('pointerdown', tip); send('pointerup', tip);
    },
    /** 게임이 지금 향하는 시점. */
    get goal() { return { dist: late.tgtDist, pitch: late.tgtPitch, yaw: late.tgtYaw }; },
  };
}
