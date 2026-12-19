// 같은 지점·같은 거리·같은 시각의 그림. 광주 기준 그림과 서울 그림이 이 파일 하나로 찍힌다.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import sharp from 'sharp';
import { areaIndex } from '../../../src/mapped/area-index.js';
import { clockFor } from '../../../src/sun-path.js';
import { streetIndex } from '../../../src/world-real/facade-props.js';
import { streetWalls } from '../../../src/world-real/ground-floor.js';
import { wallFrame } from '../../../src/world-real/street-buildings/exterior-geometry.js';
import { loadTileScene, sceneToLonLat } from './data.mjs';
import { hide, openMap } from './lib.mjs';
import { replacedIn } from './replaced.mjs';

/** 거리 네 가지: 벽에서 1.5m, 6m, 길 건너 40m, 위에서. [이름, 떨어진 거리, 눈높이, 겨누는 높이]. */
export const distances = [['wall', 1.5, 1.6, 2.6], ['near', 6, 1.6, 4], ['street', 40, 1.6, 6], ['above', null, null, null]];
/** 시각 네 가지. 해는 6월 21일의 시각으로 고정한다. */
export const DATE = '06-21', DAY = 172;
export const times = ['dawn', 'day', 'dusk', 'night'];
export const clocks = Object.fromEntries(times.map(name => { const { minute } = clockFor(name, DAY); return [name, { day: DAY, minute, text: String(Math.floor(minute / 60)).padStart(2, '0') + ':' + String(minute % 60).padStart(2, '0') }]; }));
const AERIAL = { offset: [0, 260, 200], width: 120 };
const rad = d => d * Math.PI / 180;

/** 건물 앞 길 쪽 벽의 한가운데와 바깥 방위. */
export function frontOf(item, street, built) {
  const found = streetWalls(item, street, built)[0], wall = found?.wall ?? (() => { let best; for (let i = 1; i < item.ring.length; i++) { const w = wallFrame(item.ring[i - 1], item.ring[i]); if (!best || w.length > best.length) best = w; } return best; })();
  const [mx, my, mz] = wall.at(wall.length / 2, 0, .2), [ox, , oz] = wall.at(wall.length / 2, 0, 3);
  return { point: [mx, mz], bearing: Math.round((Math.atan2(ox - mx, -(oz - mz)) * 180 / Math.PI + 360) % 360), street: Boolean(found), wallLength: +wall.length.toFixed(1) };
}

/** 한 지점(조각 안 교차로)의 촬영 대상: 건널목에서 가장 가까운 길 쪽 건물의 앞면. */
export function targetAt(c, tileId, crossing) {
  const data = loadTileScene(c, tileId), built = areaIndex(data.structures.buildings), street = streetIndex(data), { ids } = replacedIn(data, { grid: c.index.grid, seoulCity: c.id === 'seoul' });
  let best, bestD = 70;
  for (const item of data.structures.buildings) {
    if (ids.has(item.id) || item.heightM < 4) continue;
    const d = Math.hypot(item.point[0] - crossing[0], item.point[1] - crossing[1]);
    if (d < bestD && streetWalls(item, street, built).length) { bestD = d; best = item; }
  }
  return best && targetOfBuilding(c, tileId, data, best);
}

/** 건물 하나의 촬영 대상. */
export function targetOfBuilding(c, tileId, data, item, name) {
  const built = areaIndex(data.structures.buildings), street = streetIndex(data), front = frontOf(item, street, built), [lon, lat] = sceneToLonLat(c, tileId, front.point);
  return { building: item.id, name: name ?? item.name ?? null, heightM: item.heightM, floors: item.floors ?? null, use: item.use || (item.role && item.role !== 'yes' ? item.role : null), tile: tileId, lon: +lon.toFixed(6), lat: +lat.toFixed(6), bearing: front.bearing, wallLength: front.wallLength };
}

/** 건물 정면 기준의 카메라 값. 카메라는 정면의 바깥 방위(bearing)에서 정면을 향한다(각도 0).
 *  wall: 창 두세 칸과 1층이 함께 보이게 정면에서 5.5m, 눈높이 1.6m, 3m 높이를 겨눔.
 *  near: 정면 한 채의 1층부터 지붕까지가 화면에 들어오게 세로 화각 47°·가로 비율 1.68로 거리를 건물 높이(0.78배)와 정면 너비에서 구한다(8~80m), 높이의 45%를 겨눔.
 *  street: 길 건너 40m, 건물 높이의 4할을 겨눔. above: 위에서 폭 120m. */
export function frontViews(target) {
  const half = Math.tan(rad(47) / 2), aspect = 1262 / 752, H = target.heightM, W = target.wallLength ?? 12;
  const fit = Math.max(H * .78 / half, W * .55 / (half * aspect));
  const near = Math.round(Math.min(80, Math.max(8, fit)) * 10) / 10;
  return { wall: [5.5, 1.6, 3], near: [near, 1.6, H * .45], street: [40, 1.6, Math.max(4, H * .4)], above: [null, null, null], angleDeg: 0, nearOverHeight: +(near / H).toFixed(2) };
}

async function stand(page, at, bearing, away, eye, aim, clear) {
  const target = [at[0], at[1] + aim, at[2]];
  for (const turn of [0, 10, -10, 20, -20, 35, -35, 50, -50, 70, -70, 90, -90]) for (const scale of [1, .85, 1.2, .7, .55]) {
    const b = rad(bearing + turn), x = at[0] + Math.sin(b) * away * scale, z = at[2] - Math.cos(b) * away * scale;
    const from = await page.evaluate(([x, z, eye, target, clear]) => {
      const y = window.__ground(x, z) + eye, eyePoint = [x, y, z];
      const over = window.__blocked([x, y + 80, z], eyePoint);
      if (over && over.away < 79.5) return null;
      const hit = window.__blocked(eyePoint, target);
      return hit && hit.away < hit.of - clear ? null : eyePoint;
    }, [x, z, eye, target, clear]);
    if (from) return { eye: from, target, moved: turn !== 0 || scale !== 1 };
  }
  return null;
}

/** 대상 하나를 네 거리 × 네 시각으로 찍는다. 반환: 그림 표(파일은 `dir`에 `<id>-<거리>-<시각>.webp`). */
export async function shootTarget(app, c, target, id, dir, { width = 960, height = 600, only = times, distanceNames = ['wall', 'near', 'street', 'above'] } = {}) {
  mkdirSync(dir, { recursive: true });
  const { page, errors } = await openMap(app, { ...(c.id === 'seoul' && { city: 'seoul' }), spot: `${target.lat},${target.lon}`, name: 'x', light: 'day' }, { width: 1262, height: 752, wait: 2500 });
  const at = await page.evaluate(([lat, lon]) => window.__point(lat, lon), [target.lat, target.lon]);
  const out = [];
  const waitBuilt = async () => { for (let i = 0, ok = 0; i < 30 && ok < 2; i++) { const v = await page.evaluate(() => window.__view()); ok = v.tiles === undefined || v.built >= v.tiles ? ok + 1 : 0; if (ok < 2) await page.waitForTimeout(500); } };
  const save = async (name, camera) => {
    const file = join(dir, `${id}-${name}.webp`);
    await sharp(await page.screenshot()).resize(width, height, { fit: 'cover' }).webp({ quality: 72, effort: 5 }).toFile(file);
    out.push({ id: `${id}-${name}`, file, ...camera });
  };
  // 위에서 보는 그림이 먼저다: 위 카메라는 지도의 위 시점에서 부른다.
  if (distanceNames.includes('above')) for (const time of only) {
    await page.evaluate(clock => window.__clock(clock), clocks[time]);
    await page.evaluate(([at, aerial]) => { window.__look({ close: false, target: at, offset: aerial.offset, zoom: 1 }); window.__look({ close: false, target: at, offset: aerial.offset, width: aerial.width }); }, [at, AERIAL]);
    await page.waitForTimeout(1800); await waitBuilt();
    const view = await page.evaluate(() => window.__view());
    await save(`above-${time}`, { distance: 'above', time, clock: clocks[time].text, date: DATE, camera: [...view.position, ...view.target, 0] });
  }
  const views = target.views ?? Object.fromEntries(distances.map(d => [d[0], d.slice(1)]));
  for (const name of ['wall', 'near', 'street'].filter(n => distanceNames.includes(n))) {
    const [away, eye, aim] = views[name];
    // 좁은 골목에서 자리가 없으면 거리를 줄여(street 30m·22m, near 0.8배·0.65배) 다시 찾고 실제 거리를 적는다.
    let found = null, used = away;
    for (const tryAway of name === 'street' ? [away, 30, 22] : name === 'wall' ? [away] : [away, Math.round(away * .8), Math.round(away * .65)].filter((v, i, a) => v >= 5 && a.indexOf(v) === i)) { used = tryAway; found = await stand(page, at, target.bearing, tryAway, eye, aim, Math.max(1, tryAway * (tryAway > 20 ? .12 : .3))); if (found) break; }
    for (const time of only) {
      if (!found) { out.push({ id: `${id}-${name}-${time}`, distance: name, time, failed: '카메라가 설 자리 없음' }); continue; }
      await page.evaluate(clock => window.__clock(clock), clocks[time]);
      await page.evaluate(([state]) => { window.__fov(null); window.__post(true); window.__restore(state); }, [{ close: true, target: found.target, offset: found.eye.map((v, i) => v - found.target[i]), zoom: 1 }]);
      await page.waitForTimeout(1800); await waitBuilt();
      const view = await page.evaluate(() => window.__view());
      await save(`${name}-${time}`, { distance: name, time, clock: clocks[time].text, date: DATE, camera: [...view.position, ...view.target, 47], moved: found.moved, ...(used !== away && { awayM: used }) });
    }
  }
  await page.close();
  return { pictures: out, errors };
}

/** 두 도시의 그림을 나란히: 왼쪽 기준(광주), 오른쪽 비교. 행은 거리, 열은 시각. */
export async function pairSheet(left, right, file, title = ['기준', '비교']) {
  const w = 480, h = 300, tag = (text, wd) => Buffer.from(`<svg width="${wd}" height="22"><rect width="${wd}" height="22" fill="#000a"/><text x="6" y="16" font-size="14" font-family="Apple SD Gothic Neo" fill="#fff">${text.replace(/&/g, '&amp;')}</text></svg>`);
  const cell = async (p, label) => (p?.file ? sharp(p.file).resize(w, h, { fit: 'cover' }).composite([{ input: tag(label, w) }]).toBuffer() : sharp({ create: { width: w, height: h, channels: 3, background: '#300' } }).composite([{ input: tag(label + ' 없음', w) }]).png().toBuffer());
  const items = [], rows = ['wall', 'near', 'street', 'above'], used = times.filter(t => [...left, ...right].some(p => p.time === t));
  for (const [r, d] of rows.entries()) for (const [t, time] of used.entries()) {
    const l = left.find(p => p.distance === d && p.time === time), rt = right.find(p => p.distance === d && p.time === time);
    items.push({ input: await cell(l, `${title[0]} ${d} ${time}`), left: t * w, top: r * h }, { input: await cell(rt, `${title[1]} ${d} ${time}`), left: used.length * w + 10 + t * w, top: r * h });
  }
  mkdirSync(dirname(file), { recursive: true });
  await sharp({ create: { width: 2 * used.length * w + 10, height: 4 * h, channels: 3, background: '#111' } }).composite(items).jpeg({ quality: 82 }).toFile(file);
  return file;
}
