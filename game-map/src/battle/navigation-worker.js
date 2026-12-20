import { cityGraph, cityRoute } from './navigation-graph.js';

import { decodeRoads } from './navigation-data.js';

let graph, raw;
function raster({ nodes, links, water }) {
  let x = Infinity, z = Infinity, east = -Infinity, south = -Infinity;
  for (let i = 0; i < nodes.length; i += 2) {
    x = Math.min(x, nodes[i]); z = Math.min(z, nodes[i + 1]);
    east = Math.max(east, nodes[i]); south = Math.max(south, nodes[i + 1]);
  }
  const scale = 2560 / Math.max(east - x, south - z);
  const canvas = new OffscreenCanvas(Math.ceil((east - x) * scale), Math.ceil((south - z) * scale)), ctx = canvas.getContext('2d');
  ctx.setTransform(scale, 0, 0, scale, -x * scale, -z * scale);
  ctx.fillStyle = '#304e56';
  for (const ring of water) {
    ctx.beginPath(); ctx.moveTo(ring[0], ring[1]);
    for (let i = 2; i < ring.length; i += 2) ctx.lineTo(ring[i], ring[i + 1]);
    ctx.fill();
  }
  ctx.lineWidth = 20; ctx.strokeStyle = '#62736a'; ctx.beginPath();
  for (let i = 0; i < links.length; i += 3) {
    if (links[i + 2] === 2) continue;
    const a = links[i] * 2, b = links[i + 1] * 2;
    ctx.moveTo(nodes[a], nodes[a + 1]); ctx.lineTo(nodes[b], nodes[b + 1]);
  }
  ctx.stroke();
  const image = canvas.transferToImageBitmap();
  return { bounds: [x, z, east, south], image };
}
self.onmessage = async ({ data: { url, id, from, stops, bans, breaks, map } }) => {
  try {
    if (!graph) graph = fetch(url).then(response => {
      if (!response.ok) throw new Error('도로망을 읽지 못했습니다.');
      return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    }).then(bytes => { raw = decodeRoads(new Uint8Array(bytes)); return cityGraph(raw); });
    const net = await graph;
    if (map) { const picture = raster(raw); self.postMessage({ map: picture }, [picture.image]); return; }
    const paths = [];
    for (const to of stops) {
      const path = cityRoute(net, from, to, bans, breaks);
      if (!path) break;
      paths.push(path);
      from = path.at(-1);
    }
    self.postMessage({ id, paths });
  } catch (error) {
    graph = undefined;
    self.postMessage({ id, error: error.message });
  }
};
