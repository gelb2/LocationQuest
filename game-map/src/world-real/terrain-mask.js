import * as THREE from 'three';
import { shoreline } from '../mapped/shoreline.js';
import { bankBands } from '../mapped/surface-detail.js';
import { paintContactMask } from './contact-mask.js';
import { woodland } from './woodland.js';

function drawPolygon(ctx, feature) {
  ctx.beginPath();
  for (const ring of [feature.ring, ...feature.holes]) {
    ctx.moveTo(...ring[0]);
    for (const point of ring.slice(1)) ctx.lineTo(...point);
    ctx.closePath();
  }
}

export function terrainControlTexture(data, width) {
  const [west, north, east, south] = data.manifest.bounds;
  const area = new THREE.Vector4(west, north, east - west, south - north);
  const height = Math.ceil(width * area.w / area.z);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true, alpha: false });
  const pixels = new Uint8Array(width * height * 4);
  const water = data.surface.water;
  const banks = shoreline(water, data.manifest.bounds);
  const intensity = amount => 'rgb(' + Array(3).fill(Math.round(amount * 255)).join(',') + ')';

  function collect(channel, paint) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, width, height);
    ctx.setTransform(width / area.z, 0, 0, height / area.w, -west * width / area.z, -north * height / area.w);
    paint();
    const source = ctx.getImageData(0, 0, width, height).data;
    for (let i = 0; i < pixels.length; i += 4) pixels[i + channel] = source[i];
  }

  collect(0, () => {
    ctx.fillStyle = '#fff';
    for (const shape of water) {
      drawPolygon(ctx, shape);
      ctx.fill('evenodd');
    }
  });
  collect(1, () => {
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
  collect(2, () => {
    const levels = { pitch: .59, wood: .94 };
    for (const [radius, value] of [[12, .42], [8.5, .86]]) {
      ctx.fillStyle = intensity(value);
      for (const { x, z } of woodland(data)) {
        ctx.beginPath();
        ctx.arc(x, z, radius, 0, Math.PI * 2);
        ctx.fill();
      }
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
  collect(3, () => paintContactMask(ctx, data));

  const built = new Uint8Array(width * height);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, width, height);
  ctx.setTransform(width / area.z, 0, 0, height / area.w, -west * width / area.z, -north * height / area.w);
  ctx.lineJoin = 'round';
  for (const [reach, value] of [[46, .34], [34, .67], [24, 1]]) {
    ctx.lineWidth = reach;
    ctx.strokeStyle = intensity(value);
    for (const building of data.structures.buildings) {
      drawPolygon(ctx, building);
      ctx.stroke();
    }
  }
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 8;
  for (const road of data.mobility.roads.filter(item => ['secondary', 'tertiary', 'residential', 'carriageway'].includes(item.role))) {
    drawPolygon(ctx, road);
    ctx.stroke();
  }
  const parking = data.places.landmarks.find(place => place.id === 'market-parking');
  if (parking) {
    ctx.beginPath();
    ctx.arc(...parking.point, 34, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
  }
  const coverage = ctx.getImageData(0, 0, width, height).data;
  for (let i = 0; i < built.length; i++) built[i] = pixels[i * 4 + 2] > 20 ? 0 : coverage[i * 4];
  const paved = new THREE.DataTexture(built, width, height, THREE.RedFormat);
  paved.unpackAlignment = 1;
  paved.magFilter = paved.minFilter = THREE.LinearFilter;
  paved.needsUpdate = true;

  const texture = new THREE.DataTexture(pixels, width, height);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return { texture, area, paved };
}
