import { buildingStyle, districtPalette } from '../mapped/spatial.js';
import { pixelFace, profiles } from '../lighting.js';
import { edgeQuads, lightOnEdge, paintRoof, paintWall, segment } from './block-shape.js';

export function drawBuilding(ctx, item, camera, dusk) {
  const minY = item.baseY, maxY = item.baseY + item.heightM;
  const palette = districtPalette[buildingStyle(item)];
  const sun = profiles[dusk ? 'dusk' : 'day'].sun.position;
  for (const edge of edgeQuads([item.ring,...item.holes],camera,minY,maxY)) {
    const light = paintWall(ctx, edge, palette, sun, dusk);
    if (light === null) continue;
    const [a,b,c,d] = edge.quad;
    if (camera.scale > .22) {
      const length = Math.hypot(b[0]-a[0],b[1]-a[1]);
      const rows = Math.min(12, Math.floor((maxY-minY) / 3.15));
      const columns = Math.min(18,Math.floor(length/3.6));
      for(let floor=0;floor<rows;floor++) {
        const y=(floor+.47)/rows;
        const start=segment(a,d,y), end=segment(b,c,y);
        for(let col=0;col<columns;col++){
          const [x,py]=segment(start,end,(col+.5)/columns);
          const lit = dusk && (col + floor) % 3 === 0;
          ctx.fillStyle=lit?'#dfb67d':'#414f4e';
          ctx.fillRect(Math.floor(x),Math.floor(py),camera.scale>.55?2:1,Math.max(1,Math.round(camera.scale*2)));
          if (camera.scale > .48 && (lit || (light > .15 && (col + floor * 3) % 4 === 0))) {
            ctx.fillStyle = lit ? '#f0ce94' : pixelFace('#8ea9a4', light, dusk);
            ctx.fillRect(Math.floor(x), Math.floor(py), 1, 1);
          }
        }
      }
    }
  }
  paintRoof(ctx, item, camera, maxY, palette, sun, dusk, .75);
  if (camera.scale > .30) {
    for (const { a, b, normal } of edgeQuads([item.ring], camera, minY, maxY)) {
      const direct = lightOnEdge(normal, sun);
      if (direct < .3) continue;
      ctx.beginPath();
      ctx.moveTo(...camera.project(...a, maxY));
      ctx.lineTo(...camera.project(...b, maxY));
      ctx.lineWidth = .85;
      ctx.strokeStyle = pixelFace(palette.trim, direct, dusk);
      ctx.stroke();
    }
  }
}
