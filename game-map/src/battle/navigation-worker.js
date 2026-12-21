// 정본: [목적지와 경유지](../../../design/BATTLE-CANON.md#목적지와-경유지)
import { cityGraph, cityRoute, routeToRadius } from './navigation-graph.js';

import { decodeRoads } from './navigation-data.js';

let graph, raw;
function raster({ nodes, links, water }) {
  let x = Infinity, z = Infinity, east = -Infinity, south = -Infinity;
  for (let i = 0; i < nodes.length; i += 2) {
    x = Math.min(x, nodes[i]); z = Math.min(z, nodes[i + 1]);
    east = Math.max(east, nodes[i]); south = Math.max(south, nodes[i + 1]);
  }
  const scale = 2560 / Math.max(east - x, south - z);
  const wet = new Path2D(), streets = new Path2D();
  for (const ring of water) {
    wet.moveTo(ring[0], ring[1]);
    for (let i = 2; i < ring.length; i += 2) wet.lineTo(ring[i], ring[i + 1]);
    wet.closePath();
  }
  for (let i = 0; i < links.length; i += 3) {
    if (links[i + 2] === 2) continue;
    const a = links[i] * 2, b = links[i + 1] * 2;
    streets.moveTo(nodes[a], nodes[a + 1]); streets.lineTo(nodes[b], nodes[b + 1]);
  }
  function draw(river, roads, width) {
    const canvas = new OffscreenCanvas(Math.ceil((east - x) * scale), Math.ceil((south - z) * scale)), ctx = canvas.getContext('2d');
    ctx.setTransform(scale, 0, 0, scale, -x * scale, -z * scale);
    ctx.fillStyle = river; ctx.fill(wet);
    ctx.lineWidth = width; ctx.strokeStyle = roads; ctx.stroke(streets);
    return canvas.transferToImageBitmap();
  }
  return { bounds: [x, z, east, south], image: draw('#304e56', '#62736a', 20), large: draw('#285873', '#526662', 15) };
}
self.onmessage = async ({ data: { url, id, from, stops, bans, breaks, map } }) => {
  try {
    if (!graph) graph = fetch(url).then(response => {
      if (!response.ok) throw new Error('도로망을 읽지 못했습니다.');
      return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    }).then(bytes => { raw = decodeRoads(new Uint8Array(bytes)); return cityGraph(raw); });
    const net = await graph;
    if (map) { const picture = raster(raw); self.postMessage({ map: picture }, [picture.image, picture.large]); return; }
    const paths = [];
    for (const [x, z, radius] of stops) {
      const to = [x, z];
      const path = radius && Math.hypot(x - from[0], z - from[1]) <= radius ? [from] : cityRoute(net, from, to, bans, breaks);
      if (!path) break;
      const leg = radius ? routeToRadius(path, from, to, radius) : path;
      paths.push(leg);
      from = leg.at(-1);
    }
    self.postMessage({ id, paths });
  } catch (error) {
    graph = undefined;
    self.postMessage({ id, error: error.message });
  }
};
