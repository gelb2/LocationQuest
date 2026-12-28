// 정본: [2D와 3D 동시 개발](../../design/GRAPHICS-RENDERING-CANON.md#2d와-3d-동시-개발)
// screens.mjs border --match의 화면 가운데 960m. 지붕 중심이 큰길 양쪽에 놓인 건물을 도시별 실제 입력과 짝짓는다.
import { groundSampler } from '../../game-map/src/mapped/spatial.js';
import { pixelCamera } from '../../game-map/src/pixel-real/camera.js';
import { steps } from '../../game-map/src/pixel-real/projection.js';

// 같은 격자라 각 꼭짓점은 두 도시 모두 조각 가운데 기준이다. 이름이 바뀐 번호도 원형으로 찾는다.
const outline = ({ ring }, dx = 0, dz = 0) => JSON.stringify(ring.map(([x, z]) => [Math.round((x - dx) * 1000), Math.round((z - dz) * 1000)]));

export function borderInputs(frame, flat, originals, omitted, out) {
  const [dx, dz] = flat.shift, bounds = [dx - 480, dz - 480, dx + 480, dz + 480];
  const [x, z] = frame.point(127.164645, 37.493902), ground = groundSampler(flat.elevation);
  const camera = pixelCamera({ width: 601, height: 381 }, bounds, ground), metres = 1.6;
  camera.restore({ target: [x, 0, z], zoom: steps.indexOf(metres) });
  const { project } = camera.snapshot();
  const [seoul, gwangju] = originals.map(items => new Map(items.map(item => [outline(item), item.id])));
  const present = new Map(), counts = {}, left = [];
  for (const b of flat.world.buildingsAt(bounds, metres)) {
    const key = outline(b, dx, dz), inSeoul = seoul.has(key), inGwangju = gwangju.has(key);
    if (present.has(key)) out.miss('repeatedOutline', '4_7', b.id);
    present.set(key, b.id);
    if (!inSeoul && !inGwangju) out.miss('unknownOutline', '4_7', b.id);
    const source = inSeoul ? inGwangju ? 'both' : 'seoul' : 'gwangju';
    counts[source] = (counts[source] ?? 0) + 1;
    // 그림 오른쪽 절반만 본다. CSS 2화소가 도트 하나이고 두 번째 그림의 왼쪽 위가 (0,0)이다.
    const [u, v] = project(...b.point, b.baseY + b.heightM).map(n => Math.round(n * 2));
    if (u >= 0 && u < 340 && v >= 0 && v < 760) left.push({ id: b.id, source, u, v });
  }
  for (const [key, id] of seoul) if (!present.has(key)) out.miss('lostSeoul', '4_7', id);
  const omittedIDs = omitted.map(item => item.id);
  console.log(JSON.stringify({ border: '4_7', seoul: seoul.size, gwangju: gwangju.size, counts,
    omittedIDs, left: left.sort((a, b) => a.v - b.v) }));
}
