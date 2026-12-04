import { objectContacts } from '../mapped/contact-shapes.js';
import { shoreDetails } from '../mapped/shore-details.js';
import { shoreline } from '../mapped/shoreline.js';
import { groundSampler } from '../mapped/spatial.js';
import { songjeongApproaches } from '../mapped/bridge-approach.js';
import { paintCastShadows } from './cast-shadows.js';
import { objectLayer } from './objects.js';
import { pixelShoreDetails } from './shore-detail.js';
import { pixelTerrain } from './terrain.js';
import { makePixelWater } from './water.js';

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
  const banks = shoreline(data.surface.water, data.manifest.bounds);
  const paintWater = makePixelWater(data.surface.water, banks, data.manifest.bounds, data.elevation.waterY, materials);
  const approach = songjeongApproaches(data, ground);
  const paintObjects = objectLayer(data, approach);
  return {
    resize(width, height) {
      for (const canvas of [base, foreground, shadow]) {
        canvas.width = width;
        canvas.height = height;
      }
    },
    rebuild(camera, dusk) {
      objectContext.clearRect(0, 0, foreground.width, foreground.height);
      pixelTerrain(groundContext, data, camera, ground, dusk, materials, banks, contacts, approach);
      paintCastShadows(groundContext, shadowContext, data, camera, ground, dusk);
      paintWater(groundContext, camera, 0, dusk, false);
      pixelShoreDetails(objectContext, shore, ground, camera, dusk);
      paintObjects(objectContext, camera, dusk);
    },
    draw(ctx, camera, time, dusk, reduced) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(base, 0, 0);
      if (!reduced) paintWater(ctx, camera, time, dusk, true);
      ctx.drawImage(foreground, 0, 0);
    },
  };
}
