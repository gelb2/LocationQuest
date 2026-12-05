import * as THREE from 'three';
import { shoreline } from '../mapped/shoreline.js';
import { bankBands } from '../mapped/surface-detail.js';
import { paintContactMask } from './contact-mask.js';
import { woodland } from '../mapped/woodland.js';
import { isTower } from '../mapped/spatial.js';
import { coverCanvas } from '../mapped/land-cover.js';
import { lanes, paintPlots, streetPlan } from './street-plan.js';

function drawPolygon(ctx, feature) {
  ctx.beginPath();
  for (const ring of [feature.ring, ...feature.holes]) {
    ctx.moveTo(...ring[0]);
    for (const point of ring.slice(1)) ctx.lineTo(...point);
    ctx.closePath();
  }
}

export function terrainControlTexture(data, width, streets, anisotropy, [west, north, east, south] = data.manifest.bounds) {
  const area = new THREE.Vector4(west, north, east - west, south - north);
  const height = Math.ceil(width * area.w / area.z);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true, alpha: false });
  const pixels = new Uint8Array(width * height * 4), built = new Uint8Array(width * height * 4);
  const water = data.surface.water, towers = data.structures.buildings.filter(isTower), halls = data.structures.buildings.filter(item => item.roof === 'hanok');
  const banks = shoreline(water, data.manifest.bounds);
  const intensity = amount => 'rgb(' + Array(3).fill(Math.round(amount * 255)).join(',') + ')';

  function collect(target, channel, paint) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, width, height);
    ctx.setTransform(width / area.z, 0, 0, height / area.w, -west * width / area.z, -north * height / area.w);
    paint();
    const source = ctx.getImageData(0, 0, width, height).data;
    for (let i = 0; i < target.length; i += 4) target[i + channel] = source[i];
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
    for (const [radius, value] of [[12, .42], [8.5, .86]]) {
      ctx.fillStyle = intensity(value);
      for (const { x, z } of woodland(data)) {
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
      ctx.fillStyle = intensity(levels[shape.role] ?? .8);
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
  const paved = new THREE.DataTexture(built, width, height);
  paved.magFilter = paved.minFilter = THREE.LinearFilter;
  paved.needsUpdate = true;

  const texture = new THREE.DataTexture(pixels, width, height);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return { texture, area, paved, plan: streetPlan(data, streets, anisotropy, [west, north, east, south]), planTexel: area.z / streets };
}
