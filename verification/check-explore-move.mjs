// 정본: [메모리와 끊김](../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// node verification/check-explore-move.mjs <로컬 주소> <기록 폴더> <chrome|webkit> <phone|desktop> [구역,…] [가까운 거리 m]
// 첫 화면에서 탐색으로 들어가 동네 단추로 다섯 곳을 차례로 옮긴다. 20초 안에 조각이 다 서지 않거나, 숨은 묶음이나 가까운 먼 상자 건물이 남거나, 450~800m에 땅과 건물을 그리지 않은 자리가 있으면 실패한다.
// 장소 판의 목록을 끝까지 밀었을 때 닫기 단추가 판 밖으로 나가도 실패한다.
// 가까운 거리는 보는 곳에서 700m다.
// 새 동네의 첫 화면을 그린 뒤부터 조각 준비를 판정한다. 4초 비교와 20초 조각 검사는 따로 기록한다.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { bareGround, enterExplore, openPage, pickPlace, places } from './explore-page.mjs';
import { takeSlot } from '../game-map/tools/capture-slot.mjs';

/** 페이지 안에서 돈다. 조각의 낱개 파일과 묶음을 부른 시각을 지도와 같은 시계로 적는다. */
function watchTileRequests() {
  const fetch = window.fetch;
  const tile = /\/cities\/[a-z-]+\/(?:tiles|buildings\/(?:tiles|meshes)|flight|wide|rest|starts)\/-?\d+_-?\d+(?:[./-]|$)/u;
  window.fetch = function (input, ...rest) {
    const move = window.__lqExploreMove;
    if (move?.timing.clickMs != null) {
      try {
        const url = new URL(input instanceof Request ? input.url : input, document.baseURI);
        if (url.origin === location.origin && tile.test(url.pathname)) move.timing.tileRequests.push({ path: url.pathname, startMs: performance.now() });
      } catch { /* 주소가 잘못됐으면 fetch 가 처리한다. */ }
    }
    return fetch.call(this, input, ...rest);
  };
}

/** 한 번의 이동을 관측한다. 화면으로 보낸 그리기 호출의 반환 시각을 읽는다. */
export function watchMove({ id, title }) {
  const timing = {
    timeOriginMs: performance.timeOrigin, pointerDownMs: null, clickMs: null,
    coverShownMs: null, coverGoneMs: null, firstUncoveredDrawMs: null, tileRequests: [],
  };
  const events = new AbortController(), { signal } = events;
  const overlay = document.getElementById('overlay');
  let cover, restoreDraw;

  function regionRow(event) {
    return event.isTrusted && event.target instanceof Element &&
      event.target.closest('.region-list [role=option]')?.textContent.trim() === title;
  }
  function checkCover() {
    if (!overlay.hidden && overlay.querySelector('progress.moving')) timing.coverShownMs ??= performance.now();
    if (overlay.hidden && timing.coverShownMs !== null) timing.coverGoneMs ??= performance.now();
  }
  function watchDraw() {
    const battle = window.__battle, world = battle?.world;
    const start = window.__view?.().target;
    if (!start || !world || world.scene !== window.__scene) return;
    const film = world.film, render = film.render, canvas = battle.renderer.domElement;
    restoreDraw = () => { if (film.render === observeDraw) film.render = render; };
    function observeDraw(...args) {
      const [scene, , seconds, , output] = args;
      const result = render.apply(this, args);
      const drawMs = performance.now();
      // 준비 그림의 시계는 0이다. 이미 그린 버퍼와 이전 동네의 그림은 세지 않는다.
      if (scene !== world.scene || seconds <= 0 || output != null || !overlay.hidden || document.hidden ||
        !canvas.isConnected || new URLSearchParams(location.search).get('region') !== id) return result;
      const [x, , z] = window.__view().target;
      if (Math.hypot(x - start[0], z - start[2]) > 700 && document.querySelector('.place-name')?.textContent === title &&
        canvas.checkVisibility({ visibilityProperty: true, opacityProperty: true })) {
        timing.firstUncoveredDrawMs = drawMs;
        restoreDraw();
      }
      return result;
    }
    film.render = observeDraw;
  }

  window.addEventListener('pointerdown', event => {
    if (timing.clickMs === null && regionRow(event)) timing.pointerDownMs = performance.now();
  }, { capture: true, signal });
  window.addEventListener('click', event => {
    if (timing.clickMs !== null || !regionRow(event)) return;
    timing.clickMs = performance.now();
    if (!overlay) return;
    cover = new MutationObserver(checkCover);
    cover.observe(overlay, { attributes: true, attributeFilter: ['hidden'], childList: true });
    watchDraw();
  }, { capture: true, signal });

  window.__lqExploreMove = {
    timing,
    ready(seen, last) {
      // 보는 곳과 이름이 먼저 바뀌어도 먼 건물은 앞 동네의 그림을 쓸 수 있다.
      return timing.firstUncoveredDrawMs !== null &&
        Math.hypot(seen.target[0] - last[0], seen.target[1] - last[1]) > 700 && seen.name === title &&
        seen.built > 0 && seen.built === seen.tiles && !seen.hidden && !seen.boxes;
    },
    finish() {
      const observedUntilMs = performance.now();
      cover?.disconnect();
      restoreDraw?.();
      events.abort();
      delete window.__lqExploreMove;
      if (timing.clickMs === null) timing.tileRequests = null;
      return { ...timing, observedUntilMs };
    },
  };
}

async function main() {
  const [origin, out, engine, shape, pick = Object.keys(places).join(), near = 700] = process.argv.slice(2), ids = pick.split(',');
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname));
  assert.ok(out && ['chrome', 'webkit'].includes(engine) && ['phone', 'desktop'].includes(shape) && ids.every(id => places[id]) && Number(near) > 0);
  const report = { engine, shape, near: Number(near), errors: [], places: {}, timings: [], missedTaps: 0, close: [], passed: false };
  await mkdir(out, { recursive: true });
  await takeSlot(console.log);
  let browser, page;

  try {
    const opened = await openPage({ engine, shape, report });
    ({ browser, page } = opened);
    const look = last => page.evaluate(({ near, last }) => {
      const view = window.__view(), [x, , z] = view.target;
      let hidden = 0, boxes = 0;
      window.__scene.traverse(object => {
        // 멀어서 끈 차는 숨은 조각이 아니다.
        const { held } = object.userData;
        if (held?.size && !(held.size === 1 && held.has('far'))) hidden++;
        if (object.name !== 'Far buildings' || !object.visible) return;
        for (const { x: bx, z: bz, way } of object.geometry.userData.standing()) if (way !== 'none' && Math.hypot(bx - x, bz - z) < near) boxes++;
      });
      const seen = { name: document.querySelector('.place-name').textContent, target: [Math.round(x), Math.round(z)], tiles: view.tiles, built: view.built, hidden, boxes };
      return { seen, ready: last ? window.__lqExploreMove.ready(seen, last) : false };
    }, { near: Number(near), last });
    await enterExplore(opened, origin, '&debug&seed=2');
    await page.evaluate(watchTileRequests);
    let last = (await look()).seen.target;
    for (const id of ids) {
      const [, title] = places[id];
      let checked;
      await page.evaluate(watchMove, { id, title });
      try {
        await pickPlace(opened, id, report);
        const from = Date.now();
        let seen, ready;
        do {
          await page.waitForTimeout(500);
          ({ seen, ready } = await look(last));
        } while (!ready && Date.now() - from < 20000);
        last = seen.target;
        checked = report.places[id] = { ...seen, ready, bare: await page.evaluate(bareGround), seconds: +((Date.now() - from) / 1000).toFixed(1) };
        await page.screenshot({ path: join(out, `${engine}-${shape}-${id}.jpg`), type: 'jpeg', quality: 84 });
      } finally {
        const timing = await page.evaluate(() => window.__lqExploreMove?.finish() ?? null).catch(() => null);
        const { clickMs = null, coverGoneMs = null, firstUncoveredDrawMs = null, tileRequests = null } = timing ?? {};
        const clickToDrawMs = clickMs === null || firstUncoveredDrawMs === null ? null : firstUncoveredDrawMs - clickMs;
        const coverToDrawMs = coverGoneMs === null || firstUncoveredDrawMs === null || firstUncoveredDrawMs < coverGoneMs ? null : firstUncoveredDrawMs - coverGoneMs;
        const firstDrawWithinFourSeconds = clickToDrawMs === null || !checked?.ready || checked.bare.length ? null : clickToDrawMs <= 4000;
        const tileRequestsAfterCoverCount = coverGoneMs === null || tileRequests === null ? null : tileRequests.filter(({ startMs }) => startMs >= coverGoneMs).length;
        report.timings.push({ id, timing, clickToDrawMs, coverToDrawMs, firstDrawWithinFourSeconds, tileRequestsAfterCoverCount });
      }
    }
    assert.deepEqual(Object.entries(report.places).filter(([, place]) => !place.ready).map(([id]) => places[id][1]), [], '옮긴 동네의 첫 그림 또는 가까운 조각 준비를 확인하지 못했다');
    assert.deepEqual(Object.entries(report.places).filter(([, place]) => place.bare.length).map(([id, place]) => [places[id][1], place.bare]), [], '보는 곳에서 450~800m에 땅과 건물이 없는 자리가 있다');
    assert.ok(report.close.length && report.close.every(({ inside }) => inside), '목록을 밀면 닫기 단추가 판 밖으로 나간다');
    assert.deepEqual(report.errors, []);
    report.passed = true;
  } catch (error) {
    report.failure = String(error);
    report.screen = await page?.evaluate(() => document.body.innerText.slice(0, 300)).catch(() => null);
    throw error;
  } finally {
    await browser?.close();
    await writeFile(join(out, `${engine}-${shape}-explore-move.json`), JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ engine, shape, passed: report.passed, failure: report.failure?.slice(0, 300), places: report.places, missedTaps: report.missedTaps, close: report.close, errors: report.errors.slice(0, 4), screen: report.screen }));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
