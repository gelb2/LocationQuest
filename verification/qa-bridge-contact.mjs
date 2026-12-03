import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { Group, MeshStandardMaterial, Raycaster, Vector3 } from 'three';
import { bridgeRails } from '../game-map/src/mapped/bridge-details.js';
import { loadMappedScene } from '../game-map/src/mapped/load-scene.js';
import { containsPoint } from '../game-map/src/mapped/polygon-coverage.js';
import { groundSampler } from '../game-map/src/mapped/spatial.js';
import { songjeongApproaches } from '../game-map/src/world-real/bridge-approach.js';
import { assembleBridges } from '../game-map/src/world-real/bridges.js';
import { terminalGrade } from '../game-map/src/world-real/street-buildings/terminal-grade.js';
import { terminalPlan } from '../game-map/src/world-real/street-buildings/terminal-plan.js';

const environment = 'LocationQuest Gyeongan Songjeong Bridge mesh, Three.js 0.187.0';
const dataOrigin = new URL('../game-map/public/data/gyeongan/', import.meta.url);
const hash = value => createHash('sha256').update(Buffer.from(value)).digest('hex');
const manifest = await readFile(new URL('manifest.json', dataOrigin));
const data = await loadMappedScene(dataOrigin.href, {
  hash,
  fetcher: async url => new Response(await readFile(new URL(url))),
});
const ground = groundSampler(data.elevation);
const terminal = terminalPlan(data.structures.buildings);
const approach = songjeongApproaches(data, (terminal && terminalGrade(terminal, ground).surface) || ground);
const bridge = data.mobility.bridges.find(item => item.id === approach?.bridgeId && item.sourceId === 'bridges/9');
if (!bridge) throw Error('실제 장면의 송정교와 접속 형상을 찾을 수 없습니다.');
const deck = { ...bridge, ring: approach.deckRing };
const rails = bridgeRails(bridge, data.surface.water);
const referencePoints = rails.flatMap(({ posts, normal }) => posts.map(([x, z]) =>
  [1, -1].map(sign => [x + sign * normal[0] * .32, z + sign * normal[1] * .32])
    .find(point => containsPoint(deck, point))));
if (referencePoints.length !== 16 || referencePoints.some(point => !point)) {
  throw Error('송정교 난간 원본과 접촉 검사 좌표를 다시 대조해야 합니다.');
}

const group = new Group();
const opaque = new MeshStandardMaterial();
assembleBridges(group, [bridge], data.surface.water, { deck: opaque, bridge: opaque, darkMetal: opaque }, approach);
group.updateMatrixWorld(true);
const overlays = group.children.filter(child => child.isMesh && child.material.transparent && child.material.depthWrite === false);
const down = new Vector3(0, -1, 0);
const hitAt = ([x, z]) => {
  const ray = new Raycaster(new Vector3(x, bridge.deckY + .08, z), down, .03, .079);
  return ray.intersectObjects(overlays, true).length > 0;
};
const covered = referencePoints.filter(hitAt).length;
const result = { environment, reference_sha256: hash(manifest), value: covered };
if (process.env.LUBYANKA_MEASUREMENT_FILE) {
  await writeFile(process.env.LUBYANKA_MEASUREMENT_FILE, JSON.stringify(result));
} else if (process.argv[2] === 'feature') {
  console.log(JSON.stringify({ 'BRIDGE-FOOT-CONTACT': covered }));
} else {
  console.log(JSON.stringify({ ...result, total: referencePoints.length, overlays: overlays.length }));
}
