import { waterLevel } from '../mapped/water-level.js';
import { objectContacts } from '../mapped/contact-shapes.js';
import { shoreDetails } from '../mapped/shore-details.js';
import { shoreline } from '../mapped/shoreline.js';
import { groundSampler } from '../mapped/spatial.js';
import { groundAround } from '../mapped/surroundings.js';
import { songjeongApproaches } from '../mapped/bridge-approach.js';
import { profiles } from '../lighting.js';
import { paintCastShadows } from './cast-shadows.js';
import { paintLampLight } from './furniture.js';
import { objectLayer } from './objects.js';
import { outskirts, paintHaze } from './outskirts.js';
import { streetLayer } from './street-layer.js';
import { pixelShoreDetails } from './shore-detail.js';
import { pixelTerrain } from './terrain.js';
import { makePixelWater } from './water.js';

// Layers reach past the screen, so a drag slides the finished picture before it has to be drawn again.
export const overscan = 110;

function veil(ctx) {
  ctx.fillStyle = profiles.dusk.pixels.veil;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
}

export function pixelLayers(data, materials) {
  const base = document.createElement('canvas');
  const foreground = document.createElement('canvas');
  const shadow = document.createElement('canvas');
  const groundContext = base.getContext('2d', { alpha: false });
  const objectContext = foreground.getContext('2d');
  const shadowContext = shadow.getContext('2d');
  if (!groundContext || !objectContext || !shadowContext) throw new Error('2D 지도 층을 열 수 없습니다.');
  const ground = groundSampler(data.elevation);
  const shore = shoreDetails(data);
  const contacts = objectContacts(data);
  const banks = shoreline(data.surface.water, data.manifest.bounds), levels = new Map(), levelAt = waterLevel(data);
  const level = (x, z) => levels.get(x + ',' + z) ?? levels.set(x + ',' + z, levelAt(x, z)).get(x + ',' + z);
  const paintWater = makePixelWater(data.surface.water, banks, data.manifest.bounds, data.elevation.waterY, level, materials);
  const approach = songjeongApproaches(data, ground);
  const around = groundAround(data.elevation, ground), streets = streetLayer(data, ground);
  const paintOutskirts = outskirts(data, around);
  const paintObjects = objectLayer(data, approach, around, streets.bays);
  return {
    resize(width, height) {
      for (const canvas of [base, foreground, shadow]) {
        canvas.width = width + overscan * 2;
        canvas.height = height + overscan * 2;
      }
    },
    rebuild(screen, dusk) {
      const camera = { canvas: base, scale: screen.scale, project(x, z, y) {
        const [px, py] = screen.project(x, z, y);
        return [px + overscan, py + overscan];
      } };
      objectContext.clearRect(0, 0, foreground.width, foreground.height);
      pixelTerrain(groundContext, data, camera, ground, dusk, materials, banks, contacts, approach, paintOutskirts, streets);
      paintCastShadows(groundContext, shadowContext, data, camera, ground, dusk, level);
      paintWater(groundContext, camera, 0, dusk, false);
      if (dusk) {
        veil(groundContext);
        paintLampLight(groundContext, data.street.lamps, camera);
      }
      pixelShoreDetails(objectContext, shore, ground, camera, dusk);
      paintObjects(objectContext, camera, dusk);
      paintHaze(objectContext, camera, data.manifest.bounds, dusk);
    },
    draw(ctx, camera, time, dusk, reduced, [dx, dy]) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(base, dx - overscan, dy - overscan);
      if (!reduced) paintWater(ctx, camera, time, dusk, true);
      ctx.drawImage(foreground, dx - overscan, dy - overscan);
    },
  };
}
