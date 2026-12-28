// 정본: [2D 이동 중의 지도](../../../design/RENDERING-STRATEGY-CANON.md#2d-이동-중의-지도)
import { fetchAgain } from '../../../game-mode/src/fetch-again.js';
import { mapBuffers } from '../mapped/buffer-pool.js';
import { fetchChecked, fetchLayer, readJson } from '../mapped/load-scene.js';
import { tier } from '../world-real/picture-size.js';
import { squares } from './city-world.js';
import { traceStreets } from './preview-streets.js';
import { rise } from './projection.js';

function json(bytes) {
  try { return readJson(bytes); } finally { mapBuffers.recycle(bytes); }
}

async function terrain(base, signal) {
  const root = base + 'far/', meta = json(await fetchChecked(root + 'ground.json', fetchAgain, signal, 10000));
  const bytes = await fetchChecked(root + (meta.picture[tier] ?? meta.picture.file), fetchAgain, signal, 3000000);
  try {
    return { ...meta, image: await createImageBitmap(new Blob([bytes], { type: 'image/webp' })) };
  } finally { mapBuffers.recycle(bytes); }
}

// 큰길 좌표는 도시별 원점이 아니라 두 도시가 함께 쓰는 격자의 왼쪽 위에서 잰 미터다.
async function avenues(base, signal) {
  const { roads } = json(await fetchLayer(base + 'navigation/map-roads.json', fetchAgain, signal, 3000000));
  return roads;
}

function byTile(lines, size) {
  const groups = new Map();
  for (const line of lines) {
    const id = Math.floor(line[0] / size) + '_' + Math.floor(line[1] / size);
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(line);
  }
  return groups;
}

/** 먼 땅 한 장과 길 목록 하나씩만 보관한다. 상세 조각을 그리는 작업 스레드는 이 응답을 기다리지 않는다. */
export function overview(land, changed, picture = terrain, roads = avenues) {
  const layers = new Map(), controller = new AbortController(), { signal } = controller;
  const [east, north] = land.index.regions[land.region], grid = land.index.grid;
  function join() {
    for (const { id, base } of land.cities) {
      if (layers.has(id)) continue;
      const layer = {};
      layers.set(id, layer);
      // 한쪽을 받지 못해도 나머지와 상세 그림은 그대로 쓴다.
      picture(base, signal).then(found => {
        if (signal.aborted) return found.image.close();
        layer.ground = found;
        changed();
      }, () => {});
      roads(base, signal).then(lines => {
        if (signal.aborted) return;
        layer.roads = byTile(lines, grid.size);
        changed();
      }, () => {});
    }
  }
  join();
  return {
    join,
    paint(ctx, { left, top, metres, level }, dusk, streets) {
      const { width, height } = ctx.canvas, x = left * metres, z = top * metres + level * rise;
      const box = [x, z, x + width * metres, z + height * metres], pad = grid.size;
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      // 도시 경계 밖에서도 원경이 닿는 곳은 메운다. 겹치는 곳은 해당 조각을 낸 도시의 그림을 다시 놓는다.
      function draw({ image, west, north: upper, span }) {
        ctx.drawImage(image, (west - east - x) / metres, (north - upper - z) / metres, span / metres, span / metres);
      }
      for (const { ground } of layers.values()) if (ground) draw(ground);
      if (layers.size > 1) for (const id of squares(land.frame, box)) {
        const ground = layers.get(land.ownerOf(id))?.ground;
        if (!ground) continue;
        const [mx, mz] = land.frame.middle(id), half = grid.size / 2;
        ctx.save();
        ctx.beginPath();
        ctx.rect((mx - half - x) / metres, (mz - half - z) / metres, grid.size / metres, grid.size / metres);
        ctx.clip();
        draw(ground);
        ctx.restore();
      }
      if (dusk) {
        ctx.fillStyle = 'rgba(16,19,48,.62)';
        ctx.fillRect(0, 0, width, height);
      }
      // 경계에 걸친 선은 첫 꼭짓점이 이웃 조각에 있을 수 있다.
      const nearby = squares(land.frame, [x - pad, z - pad, box[2] + pad, box[3] + pad]);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      if (streets?.size) {
        ctx.beginPath();
        for (const id of nearby) {
          const lines = streets.get(id);
          if (!lines) continue;
          const [mx, mz] = land.frame.middle(id);
          traceStreets(ctx, lines, x - mx, z - mz, metres);
        }
        ctx.lineWidth = Math.max(1, 2 / metres);
        ctx.strokeStyle = dusk ? '#967e6b' : '#615c51';
        ctx.stroke();
      }
      ctx.beginPath();
      for (const id of nearby) {
        for (const { roads } of layers.values()) for (const line of roads?.get(id) ?? []) {
          ctx.moveTo((grid.west - east + line[0] - x) / metres, (north - grid.north + line[1] - z) / metres);
          for (let i = 2; i < line.length; i += 2) ctx.lineTo((grid.west - east + line[i] - x) / metres, (north - grid.north + line[i + 1] - z) / metres);
        }
      }
      const roadWidth = Math.max(1.5, 4 / metres);
      ctx.lineWidth = roadWidth + 2;
      ctx.strokeStyle = dusk ? '#292638' : '#554e47';
      ctx.stroke();
      ctx.lineWidth = roadWidth;
      ctx.strokeStyle = dusk ? '#a58a73' : '#dbcdb3';
      ctx.stroke();
      ctx.restore();
    },
    stop() {
      controller.abort();
      for (const { ground } of layers.values()) ground?.image.close();
      layers.clear();
    },
  };
}
