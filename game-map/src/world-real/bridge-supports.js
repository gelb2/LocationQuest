import * as THREE from 'three';
import { bridgeRails, deckThickness } from '../mapped/bridge-details.js';
import { containsPoint } from '../mapped/polygon-coverage.js';
import { roadLift } from '../mapped/bridge-approach.js';
import { approachMesh, assembleApproachEdges } from './approach-mesh.js';
import { GeometryBatch, addBatch } from './geometry.js';

const wallStep = 1.2, openSpan = 4.6, pierSpacing = 8.5;

// Closes the land ends of a road bridge down to the ground. Water, steep banks and paths under the deck stay open.
function appendAbutments(batch, deck, ground, open) {
  const top = deck.deckY - deckThickness + .04;
  const stands = ([x, z]) => {
    const y = ground(x, z);
    return y < top && y > deck.deckY - openSpan && !open([x, z]);
  };
  for (let index = 1; index < deck.ring.length; index++) {
    const [ax, az] = deck.ring[index - 1], [bx, bz] = deck.ring[index];
    const length = Math.hypot(bx - ax, bz - az), count = Math.ceil(length / wallStep);
    for (let step = 0; step < count; step++) {
      const [p, q] = [step / count, (step + 1) / count].map(t => [ax + (bx - ax) * t, az + (bz - az) * t]);
      if (!stands(p) || !stands(q)) continue;
      const u = length * step / count / 5, v = length * (step + 1) / count / 5;
      const [low, nextLow] = [p, q].map(([x, z]) => ground(x, z) - .4);
      const a = [p[0], top, p[1]], b = [q[0], top, q[1]];
      const c = [p[0], low, p[1]], d = [q[0], nextLow, q[1]];
      batch.triangle(a, b, c, [[u, top / 5], [v, top / 5], [u, low / 5]]);
      batch.triangle(b, d, c, [[v, top / 5], [v, nextLow / 5], [u, low / 5]]);
    }
  }
}

function crossing([x, z], [dx, dz], ring) {
  let nearest;
  for (let index = 1; index < ring.length; index++) {
    const [ax, az] = ring[index - 1], ex = ring[index][0] - ax, ez = ring[index][1] - az;
    const denominator = dx * ez - dz * ex;
    if (Math.abs(denominator) < 1e-9) continue;
    const along = ((ax - x) * ez - (az - z) * ex) / denominator;
    const part = ((ax - x) * dz - (az - z) * dx) / denominator;
    if (along >= 0 && part >= 0 && part <= 1 && !(nearest < along)) nearest = along;
  }
  return nearest;
}

/** A road that stops short of the deck continues onto it at an even grade. */
export function approachSlabs(deck, roads, ground) {
  const slabs = [];
  for (const road of roads) {
    const line = road.centerlines?.[0];
    if (!line || line.length < 2 || road.widthM < 8) continue;
    for (const [end, behind] of [[line[0], line[1]], [line.at(-1), line.at(-2)]]) {
      const length = Math.hypot(end[0] - behind[0], end[1] - behind[1]);
      const axis = [0, 1].map(i => (end[i] - behind[i]) / length);
      if (length < 2 || length > 30 || containsPoint(deck, behind)) continue;
      const aside = width => [behind[0] - axis[1] * width, behind[1] + axis[0] * width];
      const wide = Math.max(road.widthM, deck.widthM * .86) / 2;
      const reach = [-wide, wide].map(width => crossing(aside(width), axis, deck.ring));
      if (reach.some(distance => !(distance <= length + 20))) continue;
      const from = ground(...behind) + roadLift + .03;
      const frames = Array.from({ length: 9 }, (_, step) => [-1, 1].map((sign, side) => {
        const t = step / 8, along = (reach[side] + .4) * t;
        const [x, z] = aside(sign * (road.widthM / 2 + (wide - road.widthM / 2) * Math.min(1, t * 1.6)));
        return [x + axis[0] * along, from + (deck.deckY + .02 - from) * t * t * (3 - 2 * t), z + axis[1] * along];
      }));
      slabs.push({ roadId: road.id, frames });
    }
  }
  return slabs;
}

function appendSkirts(batch, slabs, ground, open) {
  for (const { frames } of slabs) {
    for (const side of [0, 1]) {
      for (let index = 1; index < frames.length; index++) {
        const [a, b] = [frames[index - 1][side], frames[index][side]].map(([x, y, z]) => [x, y - .05, z]);
        if ([a, b].some(([x, , z]) => open([x, z]))) continue;
        const [c, d] = [a, b].map(([x, y, z]) => [x, Math.min(y, ground(x, z)) - .4, z]);
        batch.triangle(a, b, c, [a, b, c].map(([x, y, z]) => [(x + z) / 5, y / 5]));
        batch.triangle(b, d, c, [b, d, c].map(([x, y, z]) => [(x + z) / 5, y / 5]));
      }
    }
  }
}

export function pierRows(deck, water, open) {
  const side = bridgeRails(deck, water).map(run => ({ ...run, length: Math.hypot(run.end[0] - run.start[0], run.end[1] - run.start[1]) }))
    .sort((a, b) => b.length - a.length)[0];
  if (!side) return [];
  const { start, end, normal } = side;
  const inside = [1, -1].find(sign => containsPoint(deck, [0, 1].map(i => (start[i] + end[i]) / 2 + normal[i] * sign * 2)));
  if (!inside) return [];
  return [.3, .7].map(part => {
    const at = distance => [0, 1].map(i => start[i] + (end[i] - start[i]) * part + normal[i] * inside * distance);
    const columns = [];
    for (let distance = 1.6; containsPoint(deck, at(distance)) && containsPoint(deck, at(distance + 1)); distance += pierSpacing) {
      if (!open(at(distance))) columns.push(at(distance));
    }
    return columns;
  }).filter(columns => columns.length > 1);
}

export function assembleBridgeSupports(group, data, ground, paths, { bridge: material, street }, approach) {
  const { water } = data.surface, walls = new GeometryBatch(), columns = [], caps = [];
  const onPath = point => paths.some(path => containsPoint(path, point));
  const inWater = point => water.some(body => containsPoint(body, point));
  for (const deck of data.mobility.bridges.filter(item => item.role === 'official_deck_outline')) {
    appendAbutments(walls, deck, ground, point => onPath(point) || inWater(point));
    if (!deck.crossesWater) continue;
    const slabs = deck.id === approach?.bridgeId ? approach.links : approachSlabs(deck, data.mobility.roads, ground);
    appendSkirts(walls, slabs, ground, point => onPath(point) || inWater(point));
    if (deck.id !== approach?.bridgeId) {
      for (const slab of slabs) group.add(approachMesh(slab, street));
      assembleApproachEdges(group, slabs, material);
    }
    const top = deck.deckY - deckThickness;
    for (const row of pierRows(deck, water, onPath)) {
      for (const [x, z] of row) columns.push([x, Math.min(ground(x, z), data.elevation.waterY) - 1.5, z, top]);
      caps.push([row[0], row.at(-1), top]);
    }
  }
  const mesh = addBatch(group, walls, material, { cast: true });
  if (mesh) mesh.name = 'Bridge abutments';
  const helper = new THREE.Object3D();
  function instances(geometry, rows, place) {
    const batch = new THREE.InstancedMesh(geometry, material, rows.length);
    rows.forEach((row, index) => {
      helper.rotation.set(0, 0, 0);
      place(row);
      helper.updateMatrix();
      batch.setMatrixAt(index, helper.matrix);
    });
    batch.castShadow = batch.receiveShadow = true;
    group.add(batch);
  }
  if (!columns.length) return;
  instances(new THREE.CylinderGeometry(.62, .62, 1, 14), columns, ([x, low, z, top]) => {
    helper.position.set(x, (low + top) / 2, z);
    helper.scale.set(1, top - low, 1);
  });
  instances(new THREE.BoxGeometry(1, 1, 1), caps, ([[ax, az], [bx, bz], top]) => {
    helper.position.set((ax + bx) / 2, top - .4, (az + bz) / 2);
    helper.rotation.y = -Math.atan2(bz - az, bx - ax);
    helper.scale.set(Math.hypot(bx - ax, bz - az) + 2, .8, 1.5);
  });
}
