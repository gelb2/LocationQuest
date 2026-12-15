import { heightSample, wallSample } from './height-proof.mjs';
import { measure } from './model-proof.mjs';
import { checkArrival, checkCoverage } from './arrivals.mjs';
import { storeys } from '../../game-map/src/mapped/facade-grid.js';
import { shotsIn, modelPoint } from '../../game-map/src/mapped/shots.js';
import { stopSites } from '../../game-map/src/mapped/stop-sites.js';
import { stopSubjects } from '../../game-map/src/world-real/bus-stops.js';
import { arrivalSubjects } from '../../game-map/src/world-real/director.js';
import { pocketSubjects, pocketPlans } from '../../game-map/src/world-real/pocket-parks.js';
import { groundsSubjects, groundsPlans } from '../../game-map/src/world-real/grounds.js';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { readJson } from '../../game-map/src/mapped/load-scene.js';
import { loadTileIndex, loadTile, tileScene } from '../../game-map/src/mapped/load-tiles.js';
import { epsg5186 } from '../../game-map/src/mapped/tile-index.js';
import { namsanTowerPlan, namsanTowerSubject, towerSite } from '../../game-map/src/world-real/street-buildings/namsan-tower.js';
import { prepareNamsanBuildings } from '../../game-map/src/world-real/buildings.js';
import { civicPlans, civicSubjects } from '../../game-map/src/world-real/civic.js';
import { hanokSubjects, hanokPlans, villagePlan } from '../../game-map/src/world-real/hanok.js';
import { seoulPlans, seoulSubjects } from '../../game-map/src/world-real/seoul-landmarks.js';
import { tileGrounds } from '../../game-map/src/world-real/tile-grounds.js';

export async function inspect(pictures) {
  const base = new URL('../../game-map/public/cities/seoul/', import.meta.url).href;
  const opts = { fetcher: async url => new Response(await readFile(new URL(url))) };
  const index = await loadTileIndex(base, opts);
  const { size, west, north } = index.grid;
  const [tx, ty] = towerSite;
  // Keep coverage of both the original mission centre and the shaft itself.
  const centers = [towerSite, epsg5186(126.988232, 37.551317)];
  const near = (x, y, margin = 0) => centers.some(([u, v]) => Math.max(Math.abs(x - u), Math.abs(y - v)) < 1000 + margin);
  const frame = { point(lon, lat) {
    const [east, northing] = epsg5186(lon, lat);
    return [east - west, north - northing];
  } };
  const arrivals = new Map(), stops = [];
  const observed = {}, footprints = {}, ids = new Set(), generic = {}, buildings = [];
  for (const [id, p] of pictures) {
    const [x, y] = epsg5186(p.longitude, p.latitude);
    const tile = Math.floor((x - west) / size) + '_' + Math.floor((north - y) / size);
    assert.ok(index.tiles[tile], id + ' 촬영 지점이 지도 밖입니다.');
    if (near(x, y)) {
      const focus = { title: p.name, kind: p.kind, point: [x - west, north - y] };
      const [u, v] = modelPoint(frame, focus) ?? focus.point;
      const target = Math.floor(u / size) + '_' + Math.floor(v / size);
      ids.add(target);
      arrivals.set(id, { focus, target, u, v });
    }
    ids.add(tile);
    Object.assign(p, { x, y, tile });
  }
  for (const id of Object.keys(index.tiles)) {
    const [a, b] = id.split('_').map(Number);
    const x = west + (a + .5) * size, y = north - (b + .5) * size;
    if (near(x, y, size / 2)) ids.add(id);
  }
  for (const id of ids) {
    const { bytes } = await loadTile(base, index, id, opts);
    const data = tileScene(index, id, Object.fromEntries(Object.entries(bytes).map(([k, v]) => [k, readJson(v)])));
    const [a, b] = data.manifest.anchor;
    const x = west + a, y = north - b;
    data.manifest.namsanTower = [tx - x, y - ty];
    const originals = new Map(data.structures.buildings.map(b => [b.id, [b.heightQuality,b.heightM]]));
    const rawRings = new Map(data.structures.buildings.map(b => [b.id, b.ring]));
    prepareNamsanBuildings(data);
    const { terrainAt: ground, roadAt } = tileGrounds(data);
    for (const b of data.structures.buildings) {
      const px = x + b.point[0], py = y - b.point[1];
      if (b.source === 'gis_buildings' && (near(px, py) || b.sourceId === 'gis_buildings/11140000181590')) {
        const key = b.sourceId.split('/')[1];
        assert.ok(!Object.hasOwn(footprints, key), '중복 GIS 도형 ' + key);
        footprints[key] = { wallEdges:wallSample(b), tileRing: rawRings.get(b.id).map(([u,v]) => [+(x+u).toFixed(2), +(y-v).toFixed(2)]),
          original: originals.get(b.id), built: heightSample(b, data, ground), tile: id, name: b.name, use: b.use,
          ring: b.ring.map(([u,v]) => [+(x+u).toFixed(2), +(y-v).toFixed(2)]) };
        buildings.push([key, px, py, b.floors, b.heightM, b.heightQuality, storeys(b).count]);
      }
    }
    const models = seoulPlans(data, ground);
    Object.assign(observed, measure(models, ground, x, y, id));
    const halls = hanokPlans(data, ground), village = villagePlan(data);
    const fronts = civicPlans(data, roadAt, true, models, halls, village);
    const local = [...arrivals].filter(([, row]) => row.target === id);
    if (local.length) {
      const tower = namsanTowerPlan(data, index.grid), shots = shotsIn(data.manifest);
      const sites = stopSites(data, true);
      const subjects = [
        ...stopSubjects(sites, true, roadAt), ...civicSubjects(fronts), ...hanokSubjects(halls),
        ...groundsSubjects(groundsPlans(data, ground, true, fronts)), ...pocketSubjects(pocketPlans(data)),
        ...seoulSubjects(models), ...(village ? [village.subject] : []), ...(tower ? [namsanTowerSubject(tower, ground)] : []),
      ];
      for (const [key, { focus, u, v }] of local) {
        const here = shots.filter(({ point }) => Math.hypot(point[0] + a - focus.point[0], point[1] + b - focus.point[1]) < 1);
        const [subject] = arrivalSubjects(subjects, [u - a, v - b], here, focus);
        assert.ok(subject, key + ' 촬영 대상 누락 ' + focus.title);
        // The theatre and tower pins can be offset from the actual model.
        const atModel = shots.filter(({ point }) => Math.hypot(point[0] + a - u, point[1] + b - v) < 1);
        checkArrival(key, pictures.get(key), subject, atModel);
        if (key.startsWith('bus/')) {
          const number = key.slice(4).padStart(5, '0');
          const plates = sites.filter(site => Number(site.number) === Number(number));
          assert.equal(plates.length, 1, key + ' 표지판 개수');
          const [plate] = plates, p = pictures.get(key);
          assert.equal(subject.number, number, key + ' 촬영 번호');
          assert.equal(plate.number, number, key + ' 표지판 번호');
          assert.equal(p.entrance, number + '번 승차장');
          stops.push([key, p.latitude, p.longitude, p.name, number, plate.plateName ?? plate.name]);
        }
      }
    }
    for (const f of fronts) {
      if (f.custom) continue;
      for (const [key, p] of pictures) {
        if (p.name === f.name && Math.hypot(p.x - x - f.origin[0], p.y - y + f.origin[1]) < 2)
          generic[key] = [p.name, f.look.style];
      }
    }
  }
  const genericHere = [...arrivals.keys()].filter(key => generic[key]);
  assert.deepEqual(genericHere, [], '남산 중심부의 공용 현관');
  checkCoverage(arrivals);
  assert.ok([...arrivals.keys()].filter(k => k.startsWith('bus/')).length >= 43, '남산 중심부 정류장 감소');
  console.log('남산 촬영 대상 연결', arrivals.size, '정류장 번호', [...arrivals.keys()].filter(k => k.startsWith('bus/')).length);
  return { observed, footprints, tiles: [...ids].sort(), buildings, generic, stops };
}
