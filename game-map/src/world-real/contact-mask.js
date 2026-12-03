import { contactBands, objectContacts } from '../mapped/contact-shapes.js';

export function paintContactMask(ctx, scene) {
  const contacts = objectContacts(scene);
  ctx.save();
  ctx.globalCompositeOperation = 'lighten';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const { shape, reach } of contacts.outlines) {
    ctx.beginPath();
    for (const ring of [shape.ring, ...shape.holes]) {
      ctx.moveTo(...ring[0]);
      for (const point of ring.slice(1)) ctx.lineTo(...point);
      ctx.closePath();
    }
    for (const band of contactBands) {
      const level = Math.round(band.shade * 255);
      ctx.strokeStyle = 'rgb(' + [level, level, level].join(',') + ')';
      ctx.lineWidth = reach * band.reach * 2;
      ctx.stroke();
    }
  }
  for (const { point: [x, z], radius, strength } of contacts.points) {
    if (radius <= 0) continue;
    const shade = Math.round(strength * 255);
    const color = ctx.createRadialGradient(x, z, 0, x, z, radius);
    color.addColorStop(0, 'rgb(' + [shade, shade, shade].join(',') + ')');
    color.addColorStop(1, '#000');
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, z, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
