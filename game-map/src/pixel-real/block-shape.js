import { pixelFace } from './evening-paint.js';
import { depth, polygonPath } from './projection.js';

function pointsPath(ctx, points) {
  ctx.beginPath();
  points.forEach(([x,y],index) => index ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
  ctx.closePath();
}
export function segment(pointA, pointB, factor) {
  return [pointA[0]+(pointB[0]-pointA[0])*factor, pointA[1]+(pointB[1]-pointA[1])*factor];
}

export function edgeQuads(rings, camera, minY, maxY) {
  return rings.flatMap(ring => ring.slice(1).map((b,index) => {
    const a = ring[index];
    const normal = [b[1]-a[1],a[0]-b[0]];
    const mag = Math.hypot(...normal);
    return { a,b,normal:mag?normal.map(value=>value/mag):[0,0],
      depth:depth(a)+depth(b), quad:[camera.project(...a,minY),camera.project(...b,minY),
        camera.project(...b,maxY),camera.project(...a,maxY)] };
  })).sort((a,b)=>a.depth-b.depth);
}

export function paintWall(ctx, edge, palette, sun, dusk) {
  if (edge.normal[0] + edge.normal[1] < -.03) return null;
  const light = lightOnEdge(edge.normal, sun);
  ctx.fillStyle = pixelFace(palette.facade, .33 + Math.max(0, light) * .67, dusk);
  pointsPath(ctx, edge.quad);
  ctx.fill();
  if (ctx.canvas && edge.quad[0][1] - edge.quad[3][1] > 9) {
    // A thin dark line keeps walls of the same colour apart.
    ctx.strokeStyle = dusk ? '#0e162455' : '#22292a3d';
    ctx.lineWidth = .7;
    ctx.stroke();
  }
  return light;
}

export function lightOnEdge(normal, sun) {
  return (normal[0] * sun[0] + normal[1] * sun[2]) / Math.hypot(sun[0], sun[2]);
}

export function paintRoof(ctx, item, camera, height, palette, sun, dusk, edgeWidth) {
  polygonPath(ctx, item, camera.project, () => height);
  ctx.fillStyle = pixelFace(palette.roof, Math.max(.55, sun[1] / Math.hypot(...sun)), dusk);
  ctx.fill('evenodd');
  ctx.strokeStyle = pixelFace(palette.trim, .6, dusk);
  ctx.lineWidth = edgeWidth;
  ctx.stroke();
}
