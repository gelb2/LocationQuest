const ISO_X = 0.84;
const ISO_Z = 0.39;
const HEIGHT = 1.16;

export function pixelProjection(width, height, focus, scale, level = 0) {
  return (x, z, y = 0) => {
    const east = x - focus[0];
    const south = z - focus[1];
    return [width * 0.5 + (east - south) * ISO_X * scale,
      height * 0.52 + ((east + south) * ISO_Z - (y - level) * HEIGHT) * scale];
  };
}

export function unprojectDrag(dx, dy, scale) {
  const diff = dx / (ISO_X * scale);
  const sum = dy / (ISO_Z * scale);
  return [(sum + diff) / 2, (sum - diff) / 2];
}

export function mapFit(bounds, width, height) {
  const span = (bounds[2] - bounds[0]) + (bounds[3] - bounds[1]);
  return Math.min(width / (span * ISO_X), height / (span * ISO_Z)) * (width < 440 ? 1.35 : 0.99);
}

export function ringPath(ctx, ring, project, y) {
  ring.forEach(([x,z], index) => {
    const [px, py] = project(x,z,y(x,z));
    if (index) ctx.lineTo(px,py);
    else ctx.moveTo(px,py);
  });
  ctx.closePath();
}

export function polygonPath(ctx, feature, project, y) {
  ctx.beginPath();
  for (const ring of [feature.ring, ...feature.holes]) ringPath(ctx, ring, project, y);
}

export function depth(point) {
  return point[0] + point[1];
}
