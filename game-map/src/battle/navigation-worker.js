// 정본: [목적지와 경유지](../../../design/BATTLE-CANON.md#목적지와-경유지)
import { onArrival } from '../../../game-mode/src/arrivals.js';
import { fetchAgain } from '../../../game-mode/src/fetch-again.js';
import { cityGraph, roadOrigin, routeDistanceOnly, routeLegs } from './navigation-graph.js';

import { readRoads } from './navigation-data.js';

let graph, told = 0;
// 작업 스레드에서 받는 도로망도 페이지의 로딩 화면이 오고 있는 줄 알게 한다.
onArrival(() => { if (Date.now() - told > 1000) { told = Date.now(); self.postMessage({ arrived: true }); } });
function raster({ nodes, links, water }, ratio, large) {
  let x = Infinity, z = Infinity, east = -Infinity, south = -Infinity;
  for (let i = 0; i < nodes.length; i += 2) {
    x = Math.min(x, nodes[i]); z = Math.min(z, nodes[i + 1]);
    east = Math.max(east, nodes[i]); south = Math.max(south, nodes[i + 1]);
  }
  const full = 2560 / Math.max(east - x, south - z);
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
  function draw(river, roads, width, scale) {
    const canvas = new OffscreenCanvas(Math.ceil((east - x) * scale), Math.ceil((south - z) * scale)), ctx = canvas.getContext('2d');
    ctx.setTransform(scale, 0, 0, scale, -x * scale, -z * scale);
    ctx.fillStyle = river; ctx.fill(wet);
    ctx.lineWidth = width; ctx.strokeStyle = roads; ctx.stroke(streets);
    const picture = canvas.transferToImageBitmap();
    // 넘긴 자리에 같은 크기의 빈 그림이 다시 생긴다. 그 자리도 비운다.
    canvas.width = canvas.height = 0;
    return picture;
  }
  const bounds = [x, z, east, south];
  return large ? { bounds, large: draw('#285873', '#526662', 15, full) }
    : { bounds, image: draw('#304e56', '#62736a', 20, full * ratio) };
}
self.onmessage = async ({ data: { url, id, from, stops, bans, breaks, map, largeMap, plans, distance, ready } }) => {
  try {
    graph ??= fetchAgain(url).then(readRoads).then(cityGraph).catch(error => { graph = undefined; throw error; });
    const net = await graph;
    if (ready) { self.postMessage({ id }); return; }
    if (map || largeMap) {
      const picture = raster(net, map, largeMap);
      self.postMessage({ id, map: picture }, [picture.large ?? picture.image]);
      return;
    }
    if (plans) {
      const snapped = roadOrigin(net, from);
      if (!snapped) throw new Error('출발할 도로를 찾지 못했습니다.');
      self.postMessage({ id, snapped, routes: plans.map(order => routeLegs(net, snapped, order)) });
      return;
    }
    if (distance) {
      const metres = routeDistanceOnly(net, from, stops, bans, breaks, distance.grid, distance.from);
      self.postMessage({ id, metres });
      return;
    }
    self.postMessage({ id, ...routeLegs(net, from, stops, bans, breaks) });
  } catch (error) {
    self.postMessage({ id, error: error.message });
  }
};
