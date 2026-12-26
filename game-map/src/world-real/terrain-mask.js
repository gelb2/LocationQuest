import { namsanPark, summitForest, gardenPlot } from '../mapped/namsan-parks.js';
import { shoreline } from '../mapped/shoreline.js';
import { bankBands } from '../mapped/surface-detail.js';
import { paintContactMask } from './contact-mask.js';
import { woodland } from '../mapped/woodland.js';
import { isTower } from '../mapped/spatial.js';
import { coverCanvas } from '../mapped/land-cover.js';
import { drawStreetPlan, lanes, paintPlots } from './street-plan.js';
import { makeCanvas } from '../mapped/canvas.js';
import { mapBuffers } from '../mapped/buffer-pool.js';

function drawPolygon(ctx, feature) {
  ctx.beginPath();
  for (const ring of [feature.ring, ...feature.holes]) {
    ctx.moveTo(...ring[0]);
    for (const point of ring.slice(1)) ctx.lineTo(...point);
    ctx.closePath();
  }
}

/** Sizes of the ground plan over `bounds`: the mask `width` texels wide and the street plan `streets` wide. */
export function planLayout(width, streets, [west, north, east, south]) {
  return { area: [west, north, east - west, south - north], width, height: Math.ceil(width * (south - north) / (east - west)), streets, planTexel: (east - west) / streets };
}

/** Draws the ground plan: water, banks, cover and contact in `pixels`; paving, plots and lanes in `built`; the street plan as a picture.
 * Runs in a worker where it can. */
export function drawPlan(data, width, streets, bounds = data.manifest.bounds) {
  const [west, north] = bounds, { area: [, , areaZ, areaW], height } = planLayout(width, streets, bounds), area = { z: areaZ, w: areaW };
  const canvas = makeCanvas(width, height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true, alpha: false });
  const pixels = mapBuffers.array(Uint8Array, width * height * 4).fill(0), built = mapBuffers.array(Uint8Array, width * height * 4).fill(0);
  const water = data.surface.water, towers = data.structures.buildings.filter(isTower), halls = data.structures.buildings.filter(item => item.roof === 'hanok');
  const banks = shoreline(water, data.manifest.bounds);
  const intensity = amount => 'rgb(' + Array(3).fill(Math.round(amount * 255)).join(',') + ')';

  function collect(target, channel, paint) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, width, height);
    ctx.setTransform(width / area.z, 0, 0, height / area.w, -west * width / area.z, -north * height / area.w);
    paint();
    // 브라우저는 붓질을 모아 두었다가 여기서 한꺼번에 그린다. 이 줄에서 걸리는 시간은 복사가 아니라 그리기다.
    const source = ctx.getImageData(0, 0, width, height).data;
    for (let i = 0; i < target.length; i += 4) target[i + channel] = source[i];
    mapBuffers.give(source.buffer);
  }

  function outline(shapes, width, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    for (const shape of shapes) {
      drawPolygon(ctx, shape);
      ctx.stroke();
    }
  }

  // Satellite classes, 10 m apart, smoothed to the size of the mask.
  function drawCover(levels) {
    const { cover } = data.elevation, half = cover.pitch / 2;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(coverCanvas(cover, key => [levels[key] ?? 0, levels[key] ?? 0, levels[key] ?? 0]),
      cover.origin[0] - half, cover.origin[1] - half, cover.cols * cover.pitch, cover.rows * cover.pitch);
  }

  collect(pixels, 0, () => {
    ctx.fillStyle = '#fff';
    for (const shape of water) {
      drawPolygon(ctx, shape);
      ctx.fill('evenodd');
    }
  });
  collect(pixels, 1, () => {
    ctx.beginPath();
    for (const { a, b } of banks) {
      ctx.moveTo(...a);
      ctx.lineTo(...b);
    }
    ctx.lineCap = 'round';
    for (const { width, value } of bankBands) {
      ctx.lineWidth = width * 2;
      ctx.strokeStyle = intensity(value);
      ctx.stroke();
    }
  });
  collect(pixels, 2, () => {
    const levels = { pitch: .59, wood: .94 };
    drawCover({ 0: 232, 1: 200, 2: 190, 3: 150, 4: 105, 5: 40, 8: 170 });
    const woods = woodland(data);
    for (const [radius, value] of [[12, .42], [8.5, .86]]) {
      ctx.fillStyle = intensity(value);
      for (const { x, z } of woods) {
        ctx.beginPath();
        ctx.arc(x, z, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    outline(towers, 13, intensity(.8));
    outline(halls, 15, intensity(.1));
    ctx.fillStyle = intensity(.62);
    for (const zone of data.surface.riverZone) {
      drawPolygon(ctx, zone);
      ctx.fill('evenodd');
    }
    for (const shape of data.surface.green) {
      drawPolygon(ctx, shape);
      ctx.lineWidth = 4.4;
      ctx.strokeStyle = intensity(.26);
      ctx.stroke();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = intensity(.49);
      ctx.stroke();
      // Cover values through 240 are reserved for the ordinary ground.
      ctx.fillStyle = intensity(summitForest(shape) ? 1 : gardenPlot(shape) ? 249 / 255 : levels[shape.role] ?? .8);
      ctx.fill('evenodd');
    }
  });
  collect(pixels, 3, () => paintContactMask(ctx, data));

  // Ground around houses: how much of it is paved, whose plot it is and which streets are lanes.
  collect(built, 0, () => {
    ctx.lineJoin = 'round';
    // Away from buildings the satellite's built land is yards, sheds and empty plots as often as paving.
    drawCover({ 4: 112 });
    // The banks between the dikes are grass and soil, whatever the satellite took them for.
    ctx.fillStyle = '#000';
    for (const zone of data.surface.riverZone) {
      drawPolygon(ctx, zone);
      ctx.fill('evenodd');
    }
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 27;
    for (const building of data.structures.buildings) {
      if (building.roof === 'hanok') continue;
      drawPolygon(ctx, building);
      ctx.stroke();
    }
    outline(towers, 13, '#000');
    ctx.fillStyle = '#000';
    for (const park of data.surface.green) {
      drawPolygon(ctx, park);
      ctx.fill('evenodd');
    }
    ctx.lineWidth = 8;
    for (const road of data.mobility.roads.filter(item => ['secondary', 'tertiary', 'residential', 'carriageway'].includes(item.role))) {
      drawPolygon(ctx, road);
      ctx.stroke();
    }
    ctx.fillStyle = '#fff';
    for (const lot of [...data.street.parkingLots, ...data.street.roadSurfaces]) {
      drawPolygon(ctx, lot);
      ctx.fill('evenodd');
    }
  });
  collect(built, 1, () => {
    paintPlots(ctx, data.structures.buildings);
    ctx.fillStyle = '#fff';
    for (const lot of data.street.parkingLots) {
      drawPolygon(ctx, lot);
      ctx.fill('evenodd');
    }
  });
  collect(built, 2, () => {
    ctx.fillStyle = '#fff';
    for (const lane of lanes(data.street.roadSurfaces)) {
      drawPolygon(ctx, lane);
      ctx.fill('evenodd');
    }
  });
  // The fourth byte is free in the paving mask. Keep the original holes,
  // wooded parcels and water out of the open lawn and path treatment.
  const parks = data.surface.green.filter(namsanPark);
  if (parks.length) collect(built, 3, () => {
    ctx.fillStyle = '#fff';
    for (const park of parks) {
      drawPolygon(ctx, park);
      ctx.fill('evenodd');
    }
    ctx.fillStyle = '#000';
    for (const area of [...water, ...data.surface.green.filter(shape => ['wood', 'forest', 'pitch'].includes(shape.role))]) {
      drawPolygon(ctx, area);
      ctx.fill('evenodd');
    }
  });
  canvas.width = canvas.height = 0;
  return { pixels, built, plan: drawStreetPlan(data, streets, bounds) };
}
