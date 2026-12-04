import { aside } from '../mapped/aside.js';
import { parkingBays } from '../mapped/parking.js';
import { ringPath } from './projection.js';

/** Paved surfaces and paint the city records, drawn on the ground under every object. */
export function streetLayer(data, ground) {
  const { roadSurfaces, parkingLots, crosswalks, humps } = data.street;
  const stretches = data.mobility.roads.flatMap(road => road.middles ?? []);
  const bays = parkingBays(data, 5), lift = (x, z) => ground(x, z) + .4;

  function bars(ctx, camera, { center, axis, lengthM, widthM }, step, thick, color) {
    if (!axis || lengthM < 1.5) return;
    const at = (u, v) => {
      const x = center[0] + axis[0] * u - axis[1] * v, z = center[1] + axis[1] * u + axis[0] * v;
      return camera.project(x, z, lift(x, z) + .1);
    };
    ctx.beginPath();
    for (let u = -lengthM / 2 + step / 2; u < lengthM / 2; u += step) {
      ctx.moveTo(...at(u, -widthM * .46));
      ctx.lineTo(...at(u, widthM * .46));
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(.6, thick * camera.scale);
    ctx.stroke();
  }

  function lines(ctx, camera, shifts, color) {
    ctx.beginPath();
    for (const stretch of stretches) for (const shift of shifts(stretch)) {
      aside(stretch.path, shift).forEach(([x, z], index) => ctx[index ? 'lineTo' : 'moveTo'](...camera.project(x, z, lift(x, z))));
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(.5, .2 * camera.scale);
    ctx.stroke();
  }

  return {
    bays,
    surfaces(ctx, camera, dusk, pave) {
      const trace = shapes => {
        ctx.beginPath();
        for (const { ring, holes } of shapes) for (const line of [ring, ...holes]) ringPath(ctx, line, camera.project, lift);
      };
      trace([...roadSurfaces.filter(shape => shape.role !== 'sidewalk'), ...crosswalks, ...parkingLots]);
      pave();
      trace(roadSurfaces.filter(shape => shape.role === 'sidewalk'));
      ctx.fillStyle = dusk ? '#666870' : '#bab5a8';
      ctx.fill();
      if (camera.scale > .45) {
        ctx.strokeStyle = dusk ? '#83858c' : '#d8d4c8';
        ctx.lineWidth = Math.max(.6, .2 * camera.scale);
        ctx.stroke();
      }
      if (camera.scale < .3) return;
      if (camera.scale > .4) {
        lines(ctx, camera, ({ widthM }) => widthM < 5.4 ? [] : [0], dusk ? '#a08b4c' : '#e0b03e');
        lines(ctx, camera, ({ widthM }) => [-1, 1].map(side => side * (widthM / 2 - .4)), dusk ? '#8f9199' : '#dddbd0');
      }
      for (const crossing of crosswalks) bars(ctx, camera, crossing, 1, .55, dusk ? '#9a9ca6' : '#e9e7db');
      for (const hump of humps) bars(ctx, camera, hump, 1.2, .6, dusk ? '#8f7a48' : '#d8b24a');
      ctx.beginPath();
      for (const { point: [x, z], axis: [ax, az] } of bays) {
        for (const [from, to] of [[[-1.3, -2.5], [-1.3, 2.5]], [[1.3, -2.5], [1.3, 2.5]]]) {
          for (const [index, [u, v]] of [from, to].entries()) {
            const px = x + ax * u - az * v, pz = z + az * u + ax * v;
            ctx[index ? 'lineTo' : 'moveTo'](...camera.project(px, pz, lift(px, pz)));
          }
        }
      }
      ctx.strokeStyle = dusk ? '#83858c' : '#d2d0c4';
      ctx.lineWidth = Math.max(.5, .16 * camera.scale);
      ctx.stroke();
    },
  };
}
