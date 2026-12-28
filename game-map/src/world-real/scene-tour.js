// 정본: [서비스 화면](../../../design/UI-CANON.md#서비스-화면)
/** 첫 화면의 카메라가 나아가는 빠르기. 1초에 보는 거리(`reach`)의 이만큼이라, 가까이서 보든 멀리서 보든 화면이 흐르는 빠르기가 같다. 620m 밖에서 보면 초속 12m다. */
export const pace = 12 / 620;
/** 출발하거나 돌아설 때 빠르기가 바뀌는 시간(초), 이보다 늦은 장은 가렸다가 다시 보인 것으로 치는 간격(ms). */
const ease = 3, late = 250;
/** 길을 나눠 조각이 섰는지 묻는 토막의 길이와, 돌아서기 전에 비워 둘 앞길(둘 다 `reach` 의 몫). 짧은 길에서는 앞길을 길의 `shortest` 만 비운다. */
const piece = .1, room = .15, shortest = .25;
const radians = Math.PI / 180, channels = ['x', 'y', 'z', 'yaw', 'pitch', 'reach'], fine = 96;

/** 겨눈 땅과 보는 방향으로 적은 자세(`at`)를 카메라와 겨눈 곳에 적는다. `yaw` 는 보는 방향(북 0, 동 90), `pitch` 는 내려다보는 각, `reach` 는 눈에서 땅까지의 거리(m)다. */
export function overlook({ x, y, z, yaw, pitch, reach }, eye, target) {
  const back = reach * Math.cos(pitch * radians);
  target.set(x, y, z);
  eye.set(x - Math.sin(yaw * radians) * back, y + reach * Math.sin(pitch * radians), z + Math.cos(yaw * radians) * back);
}

/** 두 자세 사이에 눈과 겨눈 땅 가운데 더 많이 움직인 쪽을 `reach` 로 잰 길이. */
function apart(a, b) {
  const along = at => { const back = at.reach * Math.cos(at.pitch * radians); return [at.x - Math.sin(at.yaw * radians) * back, at.y + at.reach * Math.sin(at.pitch * radians), at.z + Math.cos(at.yaw * radians) * back]; };
  const eye = Math.hypot(...along(a).map((value, i) => value - along(b)[i]));
  return Math.max(eye, Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)) / ((a.reach + b.reach) / 2);
}

/** 자세 여럿(`stops`)을 부드럽게 잇는 길. `closed` 면 처음으로 돌아와 이어진다. 방향은 적은 각도를 그대로 이어 가므로, 한 바퀴 돌아 닫히는 길은 `closed` 에 그 각도(도)를 적는다.
 * `sample(자리, 받을 곳)` 은 그 자리의 자세를 적는다. 자리는 `reach` 로 잰 길이라 고르게 늘리면 화면이 고르게 흐른다. */
export function glidePath(stops, closed) {
  const round = closed !== undefined, points = round ? [...stops, { ...stops[0], yaw: stops[0].yaw + closed }] : stops, legs = points.length - 1;
  const spans = Array.from({ length: legs }, (_, i) => Math.max(1e-6, apart(points[i], points[i + 1])));
  const slope = (name, i) => (points[i + 1][name] - points[i][name]) / spans[i];
  /** 멈춘 자리에서 채널이 바뀌는 빠르기. 앞뒤 토막의 기울기를 길이로 나눠 섞어 꺾이지 않게 한다. */
  function bend(name, i) {
    const before = i ? i - 1 : round ? legs - 1 : 0, after = i < legs ? i : round ? 0 : legs - 1;
    return (slope(name, before) * spans[after] + slope(name, after) * spans[before]) / (spans[before] + spans[after]);
  }
  const bends = channels.map(name => points.map((_, i) => bend(name, i)));
  function on(leg, part, out) {
    const a = points[leg], b = points[leg + 1], span = spans[leg], t2 = part * part, t3 = t2 * part;
    for (let i = 0; i < channels.length; i++) {
      const name = channels[i];
      out[name] = (2 * t3 - 3 * t2 + 1) * a[name] + (t3 - 2 * t2 + part) * span * bends[i][leg] + (3 * t2 - 2 * t3) * b[name] + (t3 - t2) * span * bends[i][leg + 1];
    }
    return out;
  }
  const marks = new Float64Array(legs * fine + 1);
  let last = on(0, 0, {});
  for (let i = 1; i < marks.length; i++) {
    const next = on(Math.min(legs - 1, i / fine | 0), i === marks.length - 1 ? 1 : i % fine / fine, {});
    marks[i] = marks[i - 1] + apart(last, next);
    last = next;
  }
  const length = marks[marks.length - 1];
  return {
    length, closed: round,
    sample(at, out) {
      const place = round ? (at % length + length) % length : Math.min(length, Math.max(0, at));
      let low = 0, high = marks.length - 1;
      while (high - low > 1) { const middle = low + high >> 1; if (marks[middle] <= place) low = middle; else high = middle; }
      const exact = low + (place - marks[low]) / Math.max(1e-9, marks[high] - marks[low]), leg = Math.min(legs - 1, exact / fine | 0);
      return on(leg, exact / fine - leg, out);
    },
  };
}

/** 길을 토막으로 나눠 토막마다 `ask(자세)` 의 답을 모은다. 토막의 두 끝을 모두 묻는다. */
export function piecesOf(path, ask) {
  const count = Math.max(1, Math.ceil(path.length / piece)), ends = Array.from({ length: count + 1 }, (_, i) => ask(path.sample(path.length * Math.min(i / count, 1 - 1e-9), {})));
  return Array.from({ length: count }, (_, i) => [...new Set([...ends[i], ...ends[i + 1]])]);
}

/** 길을 따라 끊기지 않고 나아간다. 화면을 덮거나 건너뛰지 않는다. `clear(토막)` 은 그 토막에서 화면에 드는 조각이 다 서 있는지다.
 * 앞길의 조각이 다 서지 않았거나 길이 끝나면 천천히 멈췄다가 온 길을 되돌아간다. 가려져 있던 사이에 보던 자리의 조각이 내려갔으면, 다시 보일 때 다 선 가장 가까운 토막에서 잇는다.
 * 그리지 않은 동안의 시간은 세지 않는다. 장마다 객체를 만들지 않는다. */
export function glideTour(path, pieces, clear) {
  const each = path.length / pieces, ahead = Math.min(room, path.length * shortest);
  let at = 0, way = 1, speed = 0, last;
  const pieceAt = place => Math.min(pieces - 1, (path.closed ? (place % path.length + path.length) % path.length : place) / each | 0);
  const open = place => (path.closed || place >= 0 && place <= path.length) && clear(pieceAt(place));
  function settle() {
    if (clear(pieceAt(at))) return;
    const now = pieceAt(at);
    for (let i = 1; i < pieces; i++) for (const next of [now + i, now - i]) {
      const which = path.closed ? (next + pieces) % pieces : next;
      if (which < 0 || which >= pieces || !clear(which)) continue;
      at = (which + .5) * each;
      speed = 0;
      return;
    }
  }
  return {
    get at() { return at; },
    /** 처음 자리부터 멈춘 데서 출발한다. */
    start(now) { at = speed = 0; way = 1; last = now; settle(); },
    /** 한 장 나아간 자리를 돌려준다. */
    step(now) {
      const gap = now - last;
      last = now;
      if (gap > late) { settle(); return at; }
      if (!open(at + way * ahead) && open(at - way * ahead)) way = -way;
      const seconds = gap / 1000, wanted = open(at + way * ahead) ? way : 0;
      speed += (wanted - speed) * (1 - Math.exp(-seconds / ease));
      at += speed * pace * seconds;
      if (!path.closed) at = Math.min(path.length, Math.max(0, at));
      return at;
    },
  };
}
