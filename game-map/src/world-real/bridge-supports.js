import * as THREE from 'three';
import { bridgeRails, deckThickness } from '../mapped/bridge-details.js';
import { areaIndex } from '../mapped/area-index.js';
import { containsPoint } from '../mapped/polygon-coverage.js';
import { GeometryBatch, addBatch } from './geometry.js';

const wallStep = 1.2, pierSpacing = 8.5;

/** A wall under each land end of a road bridge, set back from the edge, with a return at both sides. It holds the bank the street stands on. */
function appendAbutments(batch, deck, ground, street, open) {
  const top = deck.deckY - deckThickness + .04, depth = 3.9;
  const panel = (p, q) => {
    const length = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const [a, b, c, d] = [[p[0], top, p[1]], [q[0], top, q[1]], [p[0], Math.min(top, ground(...p)) - 2.6, p[1]], [q[0], Math.min(top, ground(...q)) - 2.6, q[1]]];
    const uv = [[0, a[1] / 5], [length / 5, b[1] / 5], [0, c[1] / 5], [length / 5, d[1] / 5]];
    batch.triangle(a, b, c, [uv[0], uv[1], uv[2]]);
    batch.triangle(b, d, c, [uv[1], uv[3], uv[2]]);
  };
  for (let index = 1; index < deck.ring.length; index++) {
    const [ax, az] = deck.ring[index - 1], [bx, bz] = deck.ring[index];
    const length = Math.hypot(bx - ax, bz - az), count = Math.ceil(length / wallStep);
    if (!length) continue;
    const normal = [(bz - az) / length, (ax - bx) / length], middle = [(ax + bx) / 2, (az + bz) / 2];
    const inside = containsPoint(deck, [0, 1].map(axis => middle[axis] + normal[axis] * .5)) ? 1 : -1;
    const move = (point, reach) => [0, 1].map(axis => point[axis] + normal[axis] * inside * reach);
    let standing = false;
    for (let step = 0; step <= count; step++) {
      const [p, q] = [step / count, (step + 1) / count].map(t => [ax + (bx - ax) * t, az + (bz - az) * t]);
      const holds = step < count && street(...move(p, -.8)) && street(...move(q, -.8)) && !open(move(p, depth)) && !open(move(q, depth));
      if (holds) panel(move(p, depth), move(q, depth));
      if (holds !== standing) panel(p, move(p, depth));
      standing = holds;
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

export function assembleBridgeSupports(group, data, ground, paths, { bridge: material }) {
  const street = areaIndex(data.street.roadSurfaces);
  const { water } = data.surface, walls = new GeometryBatch(), columns = [], caps = [];
  const onPath = point => paths.some(path => containsPoint(path, point));
  const inWater = point => water.some(body => containsPoint(body, point));
  for (const deck of data.mobility.bridges.filter(item => item.role === 'official_deck_outline')) {
    appendAbutments(walls, deck, ground, street, point => onPath(point) || inWater(point));
    if (!deck.crossesWater) continue;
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
