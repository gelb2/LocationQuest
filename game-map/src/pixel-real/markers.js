import { samePlace } from '../mapped/region-pins.js';
import { placeName, written } from '../shared/copy/index.js';
import { boxOf } from '../../../game-mode/src/landscape.js';
const ink = '#172c31', colors = { live: ['#2f7de1', '#8fc0ff', '#1d52a0'], done: ['#3f9a63', '#8ed6a5', '#256842'], chosen: ['#fac84d', '#fff0b8', '#c98a1c'], other: ['#efe2b0', '#fffbe6', '#b39f63'] };
const check = [[-2, 0], [-1, 1], [0, 0], [1, -1], [2, -2]];
/** 코스의 차례를 적는 숫자. 가로 세 화소, 세로 다섯 화소이고 줄마다 비트로 적는다. */
const digits = [[7, 5, 5, 5, 7], [2, 6, 2, 2, 7], [7, 1, 7, 4, 7], [7, 1, 7, 1, 7], [5, 5, 7, 1, 1], [7, 4, 7, 1, 7], [7, 4, 7, 5, 7], [7, 1, 1, 1, 1], [7, 5, 7, 5, 7], [7, 5, 7, 1, 7]];

/** `number` 를 쓰는 화소의 자리. 가운데가 0이다. */
export function numberPixels(number) {
  const text = String(number), wide = text.length * 4 - 1, from = -Math.floor(wide / 2);
  return [...text].flatMap((digit, at) => digits[digit].flatMap((row, y) => [0, 1, 2].filter(x => row & 4 >> x).map(x => [from + at * 4 + x, y - 2])));
}

/** 고른 구역의 장소와 겹치지 않는 다른 구역의 장소. */
export const pinsBeside = (pins, places) => pins.filter(pin => !places.some(place => place.point && !place.live && samePlace(place, pin)));

/** Pins are drawn in the pixels of the map. Names are text, so they stay sharp. `heightOf` is the ground a pin stands on.
 * `touring()` says a course is open: its places carry their numbers. `visit(pin)` is told of a pressed pin of another region. */
export function pixelMarkers(canvas, layer, places, select, heightOf = place => place.baseY, { touring = () => false, visit = () => {} } = {}) {
  const sprites = new Map(), labels = new Map();
  let shown = [], others = [], given = [];

  function pin(kind, half, number) {
    const key = [kind, half, number].join();
    if (sprites.has(key)) return sprites.get(key);
    const sprite = document.createElement('canvas'), ctx = sprite.getContext('2d'), [fill, light, shade] = colors[kind], size = half * 2 + 1;
    sprite.width = sprite.height = size;
    for (let y = -half; y <= half; y++) for (let x = -half; x <= half; x++) {
      const off = kind === 'live' ? Math.round(Math.hypot(x, y) * 1.12) : Math.abs(x) + Math.abs(y);
      if (off > half) continue;
      ctx.fillStyle = off > half - 2 ? ink : off === half - 2 ? x + y < 0 ? light : shade : fill;
      ctx.fillRect(x + half, y + half, 1, 1);
    }
    ctx.fillStyle = kind === 'done' ? '#f6f9f6' : ink;
    const mark = number ? numberPixels(number) : kind === 'done' ? check : kind === 'live' ? [] : [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]];
    for (const [x, y] of mark) ctx.fillRect(x + half, y + half, 1, 1);
    sprites.set(key, sprite);
    return sprite;
  }
  /** 다른 구역의 같은 이름은 구역 이름을 붙여 가른다. */
  const nameOf = ({ title, twin, from }) => placeName(title) + (twin ? ' · ' + placeName(from.title) : '');

  /** Writes the name above its pin, unless a name is already there. */
  function name(place, x, y, size, taken) {
    const half = nameOf(place).length * size / 2 + 10, box = [x - half, y - size * 1.9, x + half, y];
    if (taken.some(other => other[0] < box[2] && other[2] > box[0] && other[1] < box[3] && other[3] > box[1])) return;
    taken.push(box);
    let label = labels.get(place.id);
    if (label?.place !== place) {
      label?.at.remove();
      const at = document.createElement('span');
      written(at, () => { at.textContent = nameOf(place); });
      at.style.cssText = `position:absolute;left:0;top:0;padding:2px 7px 3px;background:${ink};color:#f6f9f6;font-weight:700;line-height:1.35;white-space:nowrap`;
      layer.append(at);
      labels.set(place.id, label = { at, place });
    }
    const { at } = label;
    at.hidden = false;
    at.style.fontSize = size + 'px';
    at.style.boxShadow = size > 12 ? '0 0 0 2px #fac84d' : 'none';
    at.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px) translate(-50%,-100%)`;
  }
  /** 목록에서 빠진 장소의 이름을 지운다. */
  function prune() {
    const kept = new Set([...places, ...others]);
    for (const [id, { at, place }] of labels) if (!kept.has(place)) { at.remove(); labels.delete(id); }
  }

  return {
    /** 고른 구역이나 코스의 장소로 바꾼다. */
    set(next) { places = next; others = pinsBeside(given, places); prune(); },
    /** 둘레 구역의 장소. 고른 구역에 있는 곳은 뺀다. */
    beside(pins) {
      if (pins === given) return;
      given = pins;
      others = pinsBeside(given, places);
      prune();
    },
    draw(ctx, camera, active, time, scale) {
      for (const { at } of labels.values()) at.hidden = true;
      shown = [];
      const named = [], taken = [], tour = touring(), far = tour ? [] : others.map(place => ({ place, far: true }));
      // The places of the picked region stand over the others, and the picked place over them all.
      const rank = ({ place, far: other }) => place.id === active ? 2 : other ? 0 : 1;
      const list = [...far, ...places.map((place, index) => ({ place, index }))].filter(({ place }) => place.point).sort((a, b) => rank(a) - rank(b) || a.place.point[1] - b.place.point[1]);
      for (const { place, index, far: other } of list) {
        const [x, y] = camera.project(...place.point, heightOf(place)).map(Math.round), chosen = place.id === active || place.id === 'mission';
        if (x < -20 || y < -20 || x > canvas.width + 20 || y > canvas.height + 40) continue;
        const number = tour && !place.live ? index + 1 : 0, kind = place.live ? 'live' : place.done ? 'done' : chosen || place.unnamed ? 'chosen' : 'other', half = chosen ? 9 : number ? 8 : place.live ? 6 : other ? 5 : 7;
        const lift = place.live ? 0 : half + 3 + (chosen && Math.floor(time / 320) % 2 ? 2 : 0);
        ctx.fillStyle = '#0c16208c';
        ctx.fillRect(x - 3, y - 1, 7, 3);
        ctx.fillRect(x - 5, y, 11, 1);
        ctx.drawImage(pin(kind, half, number), x - half, y - lift - half);
        if (!place.unnamed && (chosen || !place.live)) named.unshift([place, (x + .5) * scale, (y - lift - half - 3) * scale, chosen ? 13 : 11]);
        shown.push({ index, pin: other ? place : undefined, x: (x + .5) * scale, y: (y - lift) * scale });
      }
      for (const place of named) name(...place, taken);
    },
    /** 누른 자리에서 가장 가까운 핀을 고른다. 고른 구역의 핀이 앞선다. 핀이 없으면 `false` 다. */
    pick(clientX, clientY) {
      const box = boxOf(layer), hit = shown.map(item => ({ ...item, gap: Math.hypot(clientX - box.left - item.x, clientY - box.top - item.y) })).filter(({ gap }) => gap <= 24);
      if (!hit.length) return false;
      const own = hit.filter(({ pin: other }) => !other), best = (own.length ? own : hit).reduce((a, b) => b.gap < a.gap ? b : a);
      if (best.pin) visit(best.pin);
      else select(best.index);
      return true;
    },
  };
}
