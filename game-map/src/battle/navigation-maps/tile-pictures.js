// 정본: [목적지와 경유지](../../../../design/BATTLE-CANON.md#목적지와-경유지)
// 작은 지도의 땅 조각 그림. 화면이 쉴 때 조금씩 그려 두고, 다 그린 조각만 내준다.
import { blocks, ground, river, roads, track } from './strokes.js';

function blendTile(ctx, size, border) {
  ctx.resetTransform();
  ctx.globalCompositeOperation = 'destination-in';
  for (let axis = 0; axis < 2; axis++) {
    const fade = ctx.createLinearGradient(0, 0, axis ? 0 : size, axis ? size : 0);
    fade.addColorStop(0, 'transparent'); fade.addColorStop(border, 'black');
    fade.addColorStop(1 - border, 'black'); fade.addColorStop(1, 'transparent');
    ctx.fillStyle = fade; ctx.fillRect(0, 0, size, size);
  }
}

/** `scale` 은 1m의 화소 수다. 조각이 열리면 `field.mapOpened`, 로딩이 앞당기면 `field.prepareMiniMap` 이 부른다. */
export function tilePictures(field, frame, scale) {
  const cached = new Map(), waiting = new Map();
  let closed = false, idle = 0;
  const schedule = fn => window.requestIdleCallback ? window.requestIdleCallback(fn, { timeout: 500 }) : setTimeout(fn, 30);
  const cancel = token => window.cancelIdleCallback ? window.cancelIdleCallback(token) : clearTimeout(token);
  function release(image) { if (image) image.width = image.height = 0; }
  function prune() {
    for (const [tile, image] of cached) {
      if (field.tiles.get(tile.id) === tile) continue;
      release(image);
      cached.delete(tile);
    }
  }
  function bake(deadline) {
    idle = 0;
    prune();
    const until = performance.now() + Math.min(2, deadline?.timeRemaining() ?? 2);
    for (const [tile, steps] of waiting) {
      if (field.tiles.get(tile.id) !== tile) { waiting.delete(tile); steps.return?.(); }
      else do {
        if (steps.next().done) { waiting.delete(tile); break; }
      } while (performance.now() < until);
      if (performance.now() >= until) break;
    }
    if (waiting.size) idle = schedule(bake);
  }
  field.mapOpened = tile => {
    prune();
    if (cached.has(tile) || waiting.has(tile)) return;
    waiting.set(tile, background(tile));
    if (!idle) idle = schedule(bake);
  };
  field.prepareMiniMap = async (tile, prepare) => {
    const steps = waiting.get(tile);
    if (!steps) return;
    waiting.delete(tile);
    let finished = false;
    try {
      while (!closed && field.tiles.get(tile.id) === tile) {
        if (await prepare(() => closed || (finished = steps.next().done))) break;
      }
    } finally {
      if (!finished) steps.return?.();
    }
  };
  // 조각 하나에 건물이 수천 개다. 같은 경로에 나눠 그리되 면은 마지막에 한 번만 채운다.
  function* background(tile) {
    const image = document.createElement('canvas'), size = Math.ceil(frame.size * scale);
    image.width = image.height = size;
    let stored = false;
    try {
      const g = image.getContext('2d');
      g.fillStyle = ground; g.fillRect(0, 0, size, size);
      g.setTransform(size / frame.size, 0, 0, size / frame.size, size / 2, size / 2);
      let count = 0;
      function* fill(shapes, color) {
        g.fillStyle = color; g.beginPath();
        for (const { ring, holes } of shapes) for (const line of [ring, ...(holes ?? [])]) {
          track(g, line, 0, 0, 0, 1);
          g.closePath();
          if (++count % 64 === 0) yield;
        }
        g.fill();
        yield;
      }
      yield* fill(tile.data.surface.water, river);
      yield* fill(tile.data.structures.buildings, blocks);
      g.strokeStyle = roads; g.lineCap = 'round';
      for (const road of tile.data.mobility.roads) {
        g.lineWidth = road.widthM >= 9 ? 2.8 : 1.2;
        g.beginPath();
        for (const line of road.centerlines ?? []) track(g, line, 0, 0, 0, 1);
        g.stroke();
        if (++count % 32 === 0) yield;
      }
      yield* fill(tile.data.mobility.bridges, roads);
      blendTile(g, size, 35 / frame.size);
      cached.set(tile, image);
      stored = true;
    } finally {
      if (!stored) release(image);
    }
  }
  for (const tile of field.tiles.values()) field.mapOpened(tile);
  return {
    of: tile => { if (cached.size > field.tiles.size) prune(); return cached.get(tile); },
    dispose() {
      if (idle) cancel(idle);
      closed = true;
      for (const steps of waiting.values()) steps.return?.();
      waiting.clear();
      for (const image of cached.values()) release(image);
      cached.clear();
      field.mapOpened = field.prepareMiniMap = undefined;
    },
  };
}
