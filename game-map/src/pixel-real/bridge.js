import { bridgePavingRing, bridgeRails } from '../mapped/bridge-details.js';
import { profiles } from '../lighting.js';
import { pixelFace } from './evening-paint.js';
import { depth, polygonPath } from './projection.js';
import { edgeQuads, lightOnEdge, paintRoof, paintWall } from './block-shape.js';

function line(ctx, start, end, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(...start);
  ctx.lineTo(...end);
  ctx.stroke();
}

function paintBridgeDeck(ctx, bridge, camera, dusk, water, links) {
  const { project, scale } = camera;
  const y = bridge.deckY;
  const rails = bridgeRails(bridge, water).sort((a, b) => depth(a.start) + depth(a.end) - depth(b.start) - depth(b.end));
  polygonPath(ctx, bridge, project, () => y);
  ctx.save();
  ctx.clip('evenodd');
  ctx.fillStyle = pixelFace(bridge.widthM >= 7 ? '#71736b' : '#a99976', .82, dusk);
  ctx.fill('evenodd');
  const paving = bridgePavingRing(links);
  if (paving.length) {
    polygonPath(ctx, { ring: paving, holes: [] }, project, () => y);
    ctx.fillStyle = pixelFace('#545954', .72, dusk);
    ctx.fill();
    if (scale > .27) for (const { hits: [a, b] } of links) {
      line(ctx, project(...a.point, y), project(...b.point, y), pixelFace('#3c453e', .68, dusk), .85);
    }
  } else if (bridge.widthM >= 7 && scale > .27 && rails.length === 2) {
    const a = rails[0], b = rails[1];
    const midpoint = (first, second) => [(first[0] + second[0]) / 2, (first[1] + second[1]) / 2];
    const direct = Math.hypot(a.start[0] - b.start[0], a.start[1] - b.start[1]);
    const crossed = Math.hypot(a.start[0] - b.end[0], a.start[1] - b.end[1]);
    const start = midpoint(a.start, direct < crossed ? b.start : b.end);
    const end = midpoint(a.end, direct < crossed ? b.end : b.start);
    ctx.setLineDash([2.5, 2]);
    line(ctx, project(...start, y), project(...end, y), dusk ? '#d9be86' : '#ded4ab', .8);
  }
  ctx.restore();
  if (scale < .22) return;
  const sun = profiles[dusk ? 'dusk' : 'day'].sun.position;
  for (const { start, end, posts, normal } of rails) {
    const light = lightOnEdge(normal, sun);
    line(ctx, project(...start, y + 1.1), project(...end, y + 1.1), '#434e46', 1.4);
    line(ctx, project(...start, y + 1.45), project(...end, y + 1.45), pixelFace(dusk ? '#897c66' : '#a7a58b', Math.max(.12, light), dusk), .75);
    for (const [index, point] of posts.entries()) {
      const head = project(...point, y + 1.45);
      line(ctx, project(...point, y), head, '#414940', .85);
      if (scale > .4 && index % 2 === 0 && light > .25) {
        ctx.fillStyle = dusk ? '#d6ac76' : '#d5dbc1';
        ctx.fillRect(Math.floor(head[0]), Math.floor(head[1]), 1, 1);
      }
    }
  }
}

const deckPalette = { facade: '#8e8d7c', roof: '#858477', trim: '#c7b78e' };

export function drawBridge(ctx, bridge, camera, dusk, water, links = []) {
  const sun = profiles[dusk ? 'dusk' : 'day'].sun.position;
  const top = bridge.deckY;
  for (const edge of edgeQuads([bridge.ring, ...bridge.holes], camera, top - 1.15, top)) {
    paintWall(ctx, edge, deckPalette, sun, dusk);
  }
  paintRoof(ctx, bridge, camera, top, deckPalette, sun, dusk, 1.4);
  paintBridgeDeck(ctx, bridge, camera, dusk, water, links);
}
