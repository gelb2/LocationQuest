export function traceRoadApproach(ctx, link, project) {
  const points = [...link.frames.map(([left]) => left), ...link.frames.map(([, right]) => right).reverse()];
  ctx.beginPath();
  points.forEach(([x, y, z], index) => ctx[index ? 'lineTo' : 'moveTo'](...project(x, z, y)));
  ctx.closePath();
}
