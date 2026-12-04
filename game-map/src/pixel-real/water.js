import { hashId } from '../mapped/spatial.js';
import { ringPath } from './projection.js';
import { projectedBank } from './shore-material.js';
import { worldPattern } from './surfaces.js';

function wash(ctx, pattern, alpha, width, height) {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, width, height);
  ctx.globalAlpha = 1;
}

export function makePixelWater(polygons, banks, bounds, waterY, materials) {
  const rings = polygons.flatMap(polygon => [polygon.ring, ...polygon.holes]);
  const [west, north, east, south] = bounds;
  const streaks = Array.from({ length: 640 }, (_, index) => {
    const seed = hashId('current:' + index);
    return [
      west + (east - west) * (seed % 1009) / 1009,
      north + (south - north) * ((seed >>> 11) % 1009) / 1009,
      1 + (seed >>> 28), index * 2.29,
    ];
  });

  function layWater(ctx, camera, dusk) {
    const { width, height } = camera.canvas;
    const ground = worldPattern(ctx, materials.deepWater, camera, { y: waterY });
    ctx.fillStyle = dusk ? '#223b51' : '#2a5e68';
    ctx.fillRect(0, 0, width, height);
    wash(ctx, ground, dusk ? .26 : .74, width, height);

    const shore = projectedBank(banks, camera.project, () => waterY);
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.strokeStyle = dusk ? '#61776b' : '#71947c';
    ctx.lineWidth = Math.max(1.4, 16 * camera.scale);
    ctx.globalAlpha = .73;
    ctx.stroke(shore);
    ctx.strokeStyle = worldPattern(ctx, materials.riverbed, camera, { y: waterY });
    ctx.lineWidth = Math.max(1, 10 * camera.scale);
    ctx.globalAlpha = dusk ? .46 : .71;
    ctx.stroke(shore);
    ctx.strokeStyle = dusk ? '#6e786b' : '#b8b589';
    ctx.lineWidth = Math.max(.8, 2.6 * camera.scale);
    ctx.globalAlpha = .84;
    ctx.stroke(shore);
    ctx.globalAlpha = 1;
  }

  return (ctx, camera, elapsed, dusk, animated) => {
    const { width, height } = camera.canvas;
    ctx.save();
    ctx.beginPath();
    for (const ring of rings) ringPath(ctx, ring, camera.project, () => waterY);
    ctx.clip('nonzero');
    const phase = elapsed * .0016;
    if (!animated) {
      layWater(ctx, camera, dusk);
      const flow = worldPattern(ctx, materials.waterFlow, camera, { y: waterY });
      wash(ctx, flow, dusk ? .24 : .42, width, height);
    } else if (camera.scale > .16) {
      const ripple = worldPattern(ctx, materials.waterGlints, camera, { x: phase * 1.1, z: -phase * .57, y: waterY });
      wash(ctx, ripple, dusk ? .18 : .35, width, height);
      ctx.strokeStyle = ripple;
      ctx.lineWidth = Math.max(.8, 3.2 * camera.scale);
      ctx.globalAlpha = dusk ? .43 : .77;
      ctx.stroke(projectedBank(banks, camera.project, () => waterY));
      ctx.globalAlpha = 1;
    }
    for (const [x, z, length, seed] of streaks) {
      const shimmer = Math.sin(seed + phase);
      if (animated && shimmer < .62) continue;
      const offset = animated ? (phase % 12) * 1.7 : 0;
      const [px, py] = camera.project(x + offset, z - offset * .43, waterY);
      if (px < 0 || px > width || py < 0 || py > height) continue;
      ctx.fillStyle = animated
        ? (dusk ? '#c8b78666' : '#e4e7b980')
        : (length % 3 === 0 ? '#203f5069' : '#cce4b845');
      ctx.fillRect(Math.floor(px), Math.floor(py), Math.max(1, Math.round(length * camera.scale * (animated ? .74 : 1))), 1);
    }
    ctx.restore();
  };
}
