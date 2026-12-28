import { placeName, written } from '../shared/copy/index.js';
import { boxOf } from '../../../game-mode/src/landscape.js';
const ink = '#172c31', colors = { live: ['#2f7de1', '#8fc0ff', '#1d52a0'], done: ['#3f9a63', '#8ed6a5', '#256842'], chosen: ['#fac84d', '#fff0b8', '#c98a1c'], other: ['#efe2b0', '#fffbe6', '#b39f63'] };
const check = [[-2, 0], [-1, 1], [0, 0], [1, -1], [2, -2]];

/** Pins are drawn in the pixels of the map. Names are text, so they stay sharp. `heightOf` is the ground a pin stands on. */
export function pixelMarkers(canvas, layer, places, select, heightOf = place => place.baseY) {
  const sprites = new Map(), labels = new Map();
  let shown = [];

  function pin(kind, half) {
    const key = kind + half;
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
    for (const [x, y] of kind === 'done' ? check : kind === 'live' ? [] : [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) ctx.fillRect(x + half, y + half, 1, 1);
    sprites.set(key, sprite);
    return sprite;
  }

  /** Writes the name above its pin, unless a name is already there. */
  function name(place, x, y, size, taken) {
    const half = placeName(place.title).length * size / 2 + 10, box = [x - half, y - size * 1.9, x + half, y];
    if (taken.some(other => other[0] < box[2] && other[2] > box[0] && other[1] < box[3] && other[3] > box[1])) return;
    taken.push(box);
    let label = labels.get(place.id);
    if (!label) {
      label = document.createElement('span');
      written(label, () => { label.textContent = placeName(place.title); });
      label.style.cssText = `position:absolute;left:0;top:0;padding:2px 7px 3px;background:${ink};color:#f6f9f6;font-weight:700;line-height:1.35;white-space:nowrap`;
      layer.append(label);
      labels.set(place.id, label);
    }
    label.hidden = false;
    label.style.fontSize = size + 'px';
    label.style.boxShadow = size > 12 ? '0 0 0 2px #fac84d' : 'none';
    label.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px) translate(-50%,-100%)`;
  }

  return {
    draw(ctx, camera, active, time, scale) {
      for (const label of labels.values()) label.hidden = true;
      shown = [];
      const named = [], taken = [];
      const chosenLast = places.map((place, index) => ({ place, index })).filter(({ place }) => place.point).sort((a, b) => (a.place.id === active) - (b.place.id === active) || a.place.point[1] - b.place.point[1]);
      for (const { place, index } of chosenLast) {
        const [x, y] = camera.project(...place.point, heightOf(place)).map(Math.round), chosen = place.id === active || place.id === 'mission';
        if (x < -20 || y < -20 || x > canvas.width + 20 || y > canvas.height + 40) continue;
        const kind = place.live ? 'live' : place.done ? 'done' : chosen || place.unnamed ? 'chosen' : 'other', half = chosen ? 9 : place.live ? 6 : 7;
        const lift = place.live ? 0 : half + 3 + (chosen && Math.floor(time / 320) % 2 ? 2 : 0);
        ctx.fillStyle = '#0c16208c';
        ctx.fillRect(x - 3, y - 1, 7, 3);
        ctx.fillRect(x - 5, y, 11, 1);
        ctx.drawImage(pin(kind, half), x - half, y - lift - half);
        if (!place.unnamed && (chosen || !place.live)) named.unshift([place, (x + .5) * scale, (y - lift - half - 3) * scale, chosen ? 13 : 11]);
        shown.push({ index, x: (x + .5) * scale, y: (y - lift) * scale });
      }
      for (const place of named) name(...place, taken);
    },
    pick(clientX, clientY) {
      const box = boxOf(layer), near = shown.map(({ index, x, y }) => ({ index, gap: Math.hypot(clientX - box.left - x, clientY - box.top - y) })).filter(({ gap }) => gap <= 24);
      if (near.length) select(near.reduce((a, b) => b.gap < a.gap ? b : a).index);
    },
  };
}
