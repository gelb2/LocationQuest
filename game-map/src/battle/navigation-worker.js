import { cityGraph, cityRoute } from './navigation-graph.js';

import { decodeRoads } from './navigation-data.js';

let graph, raw;
self.onmessage = async ({ data: { url, id, from, stops, bans, map } }) => {
  try {
    if (!graph) graph = fetch(url).then(response => {
      if (!response.ok) throw new Error('도로망을 읽지 못했습니다.');
      return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    }).then(bytes => { raw = decodeRoads(new Uint8Array(bytes)); return cityGraph(raw); });
    const net = await graph;
    if (map) { self.postMessage({ map: raw }); return; }
    const paths = [];
    for (const to of stops) {
      const path = cityRoute(net, from, to, bans);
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
