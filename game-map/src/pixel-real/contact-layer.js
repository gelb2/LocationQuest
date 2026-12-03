import { contactBands } from '../mapped/contact-shapes.js';

export function paintPixelContacts(ctx, contacts, camera, ground, dusk, dust) {
  if (camera.scale < .12) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const { shape, reach } of contacts.outlines) {
    const outline = new Path2D();
    for (const ring of [shape.ring, ...shape.holes]) {
      for (const [index, [x, z]] of ring.entries()) {
        const point = camera.project(x, z, ground(x, z) + .18);
        if (index) outline.lineTo(...point);
        else outline.moveTo(...point);
      }
      outline.closePath();
    }
    ctx.strokeStyle = dust;
    ctx.globalAlpha = dusk ? .14 : .30;
    ctx.lineWidth = Math.max(1, reach * camera.scale * 1.8);
    ctx.stroke(outline);
    ctx.strokeStyle = dusk ? '#202739' : '#322f22';
    for (const band of contactBands) {
      ctx.globalAlpha = band.shade * (dusk ? .28 : .33);
      ctx.lineWidth = Math.max(.65, band.reach * reach * camera.scale * 1.44);
      ctx.stroke(outline);
    }
  }
  ctx.globalAlpha = 1;
  for (const { point: [x, z], radius, strength } of contacts.points) {
    const [cx, cy] = camera.project(x, z, ground(x, z) + .2);
    const width = Math.max(1.3, radius * camera.scale);
    ctx.save();
    ctx.translate(Math.round(cx), Math.round(cy));
    ctx.scale(1, .53);
    const falloff = ctx.createRadialGradient(0, 0, 0, 0, 0, width);
    falloff.addColorStop(0, dusk ? '#151f299e' : '#242918a0');
    falloff.addColorStop(.43, dusk ? '#1d303b5a' : '#4a392345');
    falloff.addColorStop(1, '#292e2300');
    ctx.fillStyle = falloff;
    ctx.globalAlpha = strength;
    ctx.fillRect(-width, -width, width * 2, width * 2);
    ctx.restore();
  }
  ctx.restore();
}
