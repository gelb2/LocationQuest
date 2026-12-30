// 정본: [2D 지도 광고](../../../SKY-ADS-CANON.md#2d-지도-광고)
import { fetchAgain } from '../../../game-mode/src/fetch-again.js';
import { argosKindOf } from '../ads/argos-ci.js';
import { skyAdsEnabled } from '../ads/enabled.js';
import { groundArt, wholeAspect } from '../ads/ground-art.js';
import { flat, readTile } from '../ads/sites.js';
import { adPictures, panel } from './ad-art.js';
import { adFlight } from './ad-flight.js';
import { squares } from '../mapped/tile-index.js';
import { rise } from '../mapped/pixel-projection.js';

/** readSites와 같은 차례다. 화면에 없는 조각도 차례를 건너뛰지 않는다. */
export async function assignSites(file, signal, pause) {
  const pick = groundArt(), sites = new Map();
  let count = 0;
  for (const tile of Object.keys(file.tiles)) {
    if (signal.aborted) break;
    const rows = [];
    readTile(file, tile, rows);
    sites.set(tile, rows.map(site => {
      const { id, at, size, share, kind, facing } = site;
      return { ...pick(site), id, at, size, share, kind: argosKindOf(wholeAspect(site)), angle: flat(kind) ? -facing : 0 };
    }));
    count += rows.length;
    if (count >= 300) { count = 0; await pause(); }
  }
  return sites;
}

async function groundSites(base, signal) {
  const response = await fetchAgain(base + 'ads/seoul-ground-sites.json', { signal });
  if (response.ok) return assignSites(await response.json(), signal, () => new Promise(resolve => setTimeout(resolve, 0)));
}

function boards(ctx, view, pages, sites, land) {
  const { canvas, metres, level, left, top } = view, z = top * metres + level * rise, x = left * metres;
  const pad = 350;
  for (const tile of squares(land.frame, [x - pad, z - pad, x + canvas.width * metres + pad, z + canvas.height * metres + pad])) {
    const rows = sites.get(tile);
    if (!rows || !land.has(tile)) continue;
    const [mx, mz] = land.frame.middle(tile);
    for (const site of rows) {
      const { at, size, angle } = site, w = size[0] / metres, h = size[1] / metres;
      if (Math.max(w, h) < 2) continue;
      const [px, py] = view.project(mx + at[0], mz + at[2], at[1]), r = (w + h) / 2;
      if (px + r < 0 || py + r < 0 || px - r > canvas.width || py - r > canvas.height) continue;
      ctx.save();
      ctx.translate(Math.round(px), Math.round(py));
      if (angle) ctx.rotate(angle);
      if (Math.min(w, h) >= 4) {
        ctx.fillStyle = '#34373e';
        ctx.fillRect(-w / 2 - 1, -h / 2 - 1, w + 2, h + 2);
      }
      panel(ctx, pages, site, 0, 0, w, h);
      ctx.restore();
    }
  }
}

export function pixelAds(land, mark, base) {
  const controller = new AbortController(), { signal } = controller;
  const pages = adPictures(base, signal, mark), sky = adFlight(land.surfaceAt, land.topAt);
  let sites, asked = false;
  return {
    draw(ctx, view, time, reduced) {
      if (!asked && land.cities.some(skyAdsEnabled)) {
        asked = true;
        groundSites(base, signal).then(rows => {
          if (!signal.aborted && rows) { sites = rows; mark(); }
        }, () => {});
      }
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      if (sites) boards(ctx, view, pages, sites, land);
      if (!reduced && document.visibilityState === 'visible' && document.hasFocus() && pages.size) sky(ctx, view, pages, time);
      ctx.restore();
    },
    stop() { controller.abort(); sites = undefined; },
  };
}
