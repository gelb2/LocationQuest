// 정본: [2D 지도 광고](../../../SKY-ADS-CANON.md#2d-지도-광고)
import { argosVariant } from '../ads/argos-ci.js';
import { advertisers, airshipPanel, bannerPanel } from '../ads/catalog.js';
import { adFlightAltitude, adFlightClearance, adFlightFloor, aimAgain, craft, hasAdFlightRoom, heightMemory, launchAcross, makeFlight } from '../ads/flight.js';
import { argosAdvertiser } from '../ads/ground-art.js';
import { nearestFormat } from '../ads/sheet.js';
import { rise } from '../mapped/pixel-projection.js';
import { panel } from './ad-art.js';
import { drawPropellers } from './ad-propellers.js';

const order = ['transport', 'airship', 'duster'];
// sky-models.bin의 근거리 모형과 pawnee.js의 외곽 치수. 모형 파일을 다시 받을 필요 없이 시험에서 대조한다.
export const hulls = {
  transport: { below: 2.04, halfWidth: 20.205, nose: 14.895, tail: 14.895 },
  airship: { below: 16.11, halfWidth: 11.987, nose: 99, tail: 99 },
  duster: { below: 2.18, halfWidth: 5.51, nose: 2.6, tail: 4.95 },
};

/** sky.js의 newToken과 같은 차례. 비행선과 현수막은 각각 아르고스가 걸린 횟수를 센다. */
export function flightArt() {
  let sortie = 0;
  const passes = { airship: 0, banner: 0 };
  return kind => {
    const layer = sortie++ % advertisers.length, slot = kind === 'airship' ? 'airship' : 'banner';
    const [w, h] = slot === 'airship' ? airshipPanel : bannerPanel;
    return { layer, shape: nearestFormat(w / h), kind: 'banner', variant: layer === argosAdvertiser ? argosVariant(passes[slot]++) : 0 };
  };
}

function silhouette(ctx, kind, along) {
  ctx.fillStyle = '#333f4a';
  if (kind === 'airship') {
    ctx.fillRect(-along * .43, -along * .105, along * .08, along * .21);
    ctx.beginPath();
    ctx.ellipse(0, 0, along / 2, along * .069, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c3c6bc';
    ctx.beginPath();
    ctx.ellipse(0, -along * .012, along * .49, along * .051, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const wing = along * (kind === 'duster' ? 1.46 : 1.35);
    ctx.fillRect(-along * .46, -wing * .19, along * .09, wing * .38);
    ctx.fillRect(-along * .07, -wing / 2, along * .2, wing);
    ctx.fillRect(-along / 2, -along * .07, along, along * .14);
    ctx.fillStyle = kind === 'duster' ? '#f3be4b' : '#a9b2b0';
    ctx.fillRect(-along * .04, -wing * .47, along * .14, wing * .94);
    ctx.fillRect(-along * .4, -along * .07, along * .87, along * .09);
  }
}

function paint(ctx, view, pages, { kind, flight, art, point, tail }, tower, seconds) {
  const { metres, project } = view;
  flight.shown(point);
  if (!hasAdFlightRoom(flight, point, hulls[kind], tower, tail, bannerPanel)) return;
  const [x, y] = project(point[0], point[2], point[1]), angle = -flight.yaw - Math.PI / 2;
  const body = Math.max(5, (hulls[kind].nose + hulls[kind].tail) / metres);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  // 농업기 모형의 원점은 동체 가운데보다 기수에 가깝다. 줄이 붙는 꼬리와 축을 같은 원점에 맞춘다.
  const hull = hulls[kind], offset = (hull.nose - hull.tail) / (2 * metres);
  if (offset) ctx.translate(offset, 0);
  silhouette(ctx, kind, body);
  if (offset) ctx.translate(-offset, 0);
  if (tail && x + body >= 0 && y + body >= 0 && x - body < view.canvas.width && y - body < view.canvas.height) {
    drawPropellers(ctx, kind, flight, seconds, metres);
  }
  ctx.restore();
  if (kind === 'airship') {
    const [w, h] = airshipPanel;
    panel(ctx, pages, art, x + Math.cos(angle) * 12 / metres, y + Math.sin(angle) * 12 / metres, w / metres, h / metres);
    return;
  }
  const [w, h] = bannerPanel, { span, drop, bridle, slope } = flight.tow;
  function behind(s, sag) {
    flight.behind(s, point, 0);
    return project(point[0], point[2], point[1] - sag);
  }
  const [a, b] = behind(tail, 0), [u, v] = behind(tail + bridle, bridle * slope);
  const [cx, cy] = behind(tail + span + w / 2, drop);
  ctx.strokeStyle = '#454952';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(a, b);
  ctx.lineTo(u, v);
  const edge = cx + Math.sign(u - cx) * w / (2 * metres);
  ctx.lineTo(edge, cy - h / (2 * metres));
  ctx.moveTo(u, v);
  ctx.lineTo(edge, cy + h / (2 * metres));
  ctx.stroke();
  panel(ctx, pages, art, cx, cy, w / metres, h / metres);
}

/** 북쪽이 위인 지도의 중심과 폭으로 횡단선을 잡는다. 높이·속도·선회와 줄의 처짐은 비행 모듈에서 온다. */
export function adFlight(ground, roof = () => -Infinity) {
  const tower = (x, z) => Math.max(ground(x, z), roof(x, z));
  const elapsed = { transport: 0, duster: 0 };
  const next = flightArt(), from = { fx: 0, fz: -1 }, point = new Float64Array(3);
  let turn = 0, trial = 0, current, last, look = 0, wait = 0;
  return (ctx, view, pages, now) => {
    const dt = last === undefined ? 0 : Math.min(.1, (now - last) / 1000);
    last = now;
    if (now < wait) return;
    const { canvas, metres, left, top, level } = view, width = canvas.width * metres, height = canvas.height * metres;
    const x = left * metres + width / 2, z = top * metres + height / 2 + level * rise;
    if (current && Math.hypot(x - current.x, z - current.z) > Math.max(400, Math.hypot(width, height))) {
      current = undefined;
      trial = 0;
    }
    if (!current) {
      const kind = order[turn % order.length], spec = craft[kind], hull = hulls[kind], tail = kind === 'airship' ? 0 : hull.tail;
      const clearance = adFlightClearance(spec, hull, tail ? bannerPanel[1] : 0);
      const floor = heightMemory((px, pz) => adFlightFloor(spec, ground(px, pz), roof(px, pz), clearance));
      const flight = makeFlight(spec), trailing = tail ? tail + flight.tow.span + bannerPanel[0] + 2 : hull.tail;
      current = { kind, flight, tail, floor, trailing, point, x, z };
    }
    const { kind, flight, floor, trailing } = current, { spec } = flight;
    const reach = () => width / 2 + trailing + 20;
    from.x = x;
    from.y = level;
    const nominal = adFlightAltitude(level, level + spec.least);
    from.z = z + spec.range + (nominal - level - (current.tail ? flight.tow.drop : 0)) * rise - height * .18;
    const altitude = (range, high) => nominal + (high ? height * .3 / rise : 0);
    if (!current.art) {
      if (!launchAcross(flight, trial++, from, altitude, reach, floor, trailing, hulls[kind].nose)) return;
      trial = 0;
      turn++;
      look = now;
      current.art = next(kind);
    }
    const before = flight.run;
    flight.step(dt);
    if (now - look >= 500) {
      look = now;
      flight.goalY = Math.max(aimAgain(flight, from, reach, floor, trailing, hulls[kind].nose), altitude(flight.range, false));
    }
    if (flight.run !== before) current.art = next(kind);
    if (flight.phase === 'leave' && flight.along() > width / 2 + trailing + 20) {
      current = undefined;
      wait = now + 1500;
      return;
    }
    if (current.tail) elapsed[kind] += dt;
    paint(ctx, view, pages, current, tower, elapsed[kind]);
  };
}
