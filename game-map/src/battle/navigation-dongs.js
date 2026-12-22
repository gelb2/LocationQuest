// 정본: [목적지와 경유지](../../../design/BATTLE-CANON.md#목적지와-경유지)
import { fetchAgain } from '../../../game-mode/src/fetch-again.js';
import { fetchLayer, readJson } from '../mapped/load-scene.js';

function bordersByDong(data) {
  const borders = new Map();
  for (const [id, encoded] of Object.entries(data ?? {})) {
    const rings = encoded.map(ring => Float32Array.from(ring));
    let west = Infinity, north = Infinity, east = -Infinity, south = -Infinity;
    for (const points of rings) {
      let x = 0, z = 0;
      for (let i = 0; i < points.length; i += 2) {
        points[i] = x += points[i]; points[i + 1] = z += points[i + 1];
        west = Math.min(west, x); north = Math.min(north, z); east = Math.max(east, x); south = Math.max(south, z);
      }
    }
    borders.set(Number(id), { west, north, east, south, rings });
  }
  return borders;
}

function inBorder(border, x, z, reach = 0) {
  if (!border || x - reach < border.west || x + reach > border.east || z - reach < border.north || z + reach > border.south) return false;
  let inside = false;
  for (const points of border.rings) for (let i = 2; i < points.length; i += 2) {
    const ax = points[i - 2], az = points[i - 1], bx = points[i], bz = points[i + 1];
    const dx = bx - ax, dz = bz - az;
    if ((az > z) !== (bz > z) && x < ax + dx * (z - az) / dz) inside = !inside;
    if (!reach || x < Math.min(ax, bx) - reach || x > Math.max(ax, bx) + reach ||
        z < Math.min(az, bz) - reach || z > Math.max(az, bz) + reach) continue;
    const part = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    if ((x - ax - part * dx) ** 2 + (z - az - part * dz) ** 2 <= reach * reach) return false;
  }
  return inside;
}

export function dongGrid(data, grid) {
  if (data?.schemaVersion !== 1 || data.pitch !== 50) return null;
  const { box: [left, top, width, height], names, labels, pitch } = data;
  const bytes = atob(data.cells);
  if (bytes.length !== width * height * 2) return null;
  const cells = new Uint16Array(width * height);
  for (let i = 0; i < cells.length; i++) cells[i] = bytes.charCodeAt(2 * i) | bytes.charCodeAt(2 * i + 1) << 8;
  const borders = bordersByDong(data.borders);
  const west = grid[0] + left * pitch, north = grid[1] + top * pitch;
  const sample = (col, row) => col < 0 || col >= width || row < 0 || row >= height ? 0 : cells[row * width + col];

  return {
    name: id => names[id] ?? '',
    at(x, z) {
      const id = sample(Math.floor((x - west) / pitch), Math.floor((z - north) / pitch));
      if (!borders.size || inBorder(borders.get(id), x - grid[0], z - grid[1])) return id;
      for (const [other, border] of borders) if (other !== id && inBorder(border, x - grid[0], z - grid[1])) return other;
      return 0;
    },
    labels: labels.map(([id, x, z, size]) => ({ id, name: names[id], x: x + grid[0], z: z + grid[1], span: pitch * Math.sqrt(size) })),
    inside(x, z, id, reach) {
      if (id && borders.size) return inBorder(borders.get(id), x - grid[0], z - grid[1], reach);
      x -= west; z -= north;
      for (let row = Math.floor((z - reach) / pitch); row <= Math.floor((z + reach) / pitch); row++) {
        const dz = Math.max(0, row * pitch - z, z - (row + 1) * pitch);
        for (let col = Math.floor((x - reach) / pitch); col <= Math.floor((x + reach) / pitch); col++) {
          if (sample(col, row) === id) continue;
          const dx = Math.max(0, col * pitch - x, x - (col + 1) * pitch);
          if (dx * dx + dz * dz <= reach * reach) return false;
        }
      }
      return true;
    },
  };
}

export async function loadDongs(base, grid, signal) {
  try {
    return dongGrid(readJson(await fetchLayer(base + 'navigation/dongs.json', fetchAgain, signal, 3_000_000)), grid);
  } catch {
    return null;
  }
}

export function dongTracker(grid) {
  let current = 0, after = -Infinity, known = false;
  return (x, z, now) => {
    if (now < after) return current;
    after = now + 500;
    const next = grid.at(x, z);
    if (next === current || known && !grid.inside(x, z, next, 40)) return current;
    known = true;
    return current = next;
  };
}

export const nextDong = (current, next, hasPath) => hasPath && current && next !== current ? next : 0;
