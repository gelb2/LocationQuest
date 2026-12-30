// 정본: [공용 지도와 두 모드](../../../../WEB-ARCHITECTURE-CANON.md#공용-지도와-두-모드)
// 지도를 열고 바꾼다. 지금 보는 지도, 투입하는 동안 덮어 둔 지도, 2D 뒤에 남겨 둔 지도를 혼자 들고 있다.
import { expecting } from '../../../../game-mode/src/arrivals.js';
import { centerOf } from '../mode-address.js';
import { wake } from '../one-mode.js';
import { cameClosed, openFailure, reloadsAfter, reopened } from '../open-failure.js';
import { tileFrame } from '../tile-index.js';
import { flatIndex, following } from './follow.js';
import { graphicsWatch, reopenLost, stalledNotice } from './lost.js';
import { movedView } from './places.js';
import { standTurn } from './stand-turn.js';

const never = () => new Promise(() => {});
function dispose(rendered, mount) {
  mount?.remove();
  try { rendered?.destroy(); } catch (error) { console.error(error); }
}

// 2D 화면을 보존할 때만 3D를 뒤에 붙인다. 바로 전환하면 앞 화면의 작업을 닫는다.
function revealParked(host, mount, flat, keep) {
  if (keep) {
    mount.classList.add('mode-staged');
    host.append(mount);
    return;
  }
  dispose(flat.renderer);
  flat.controller?.abort();
  host.replaceChildren(mount);
}

function makeReopener({ origin, region, candidate, watch, mount, signal, onParked, isCurrent, onRebuild, handOver }) {
  return () => {
    if (watch.leaving || signal.aborted) return;
    if (onParked(candidate, mount)) return;
    if (!isCurrent(candidate)) return;
    if (globalThis.__rebuild) { // 재 보는 판
      candidate.suspend(true);
      const point = candidate.mode?.recoveryStart?.at ?? candidate.looking?.(), there = point && centerOf(origin, point);
      const again = () => onRebuild(there);
      if (!document.hidden) again();
      else document.addEventListener('visibilitychange', again, { once: true });
      return;
    }
    watch.leave();
    reopenLost(candidate, origin, region, handOver);
  };
}

async function handleOpenFailure(reason, { next, candidate, old, mount, watch, closed, stale, hasRenderer, onRestore, onAbortBoot, onReset, host, onBoot, page }) {
  if (!old && !stale() && !hasRenderer()) watch.failed(reason);
  if (watch.leaving) await never();
  const error = watch.lost ?? reason;
  if (stale()) { if (!hasRenderer(candidate)) dispose(candidate); return; }
  if (old) {
    dispose(candidate); mount.remove();
    const { mount: _, ...before } = old;
    onRestore(before);
    throw error;
  }
  if (reloadsAfter(error, closed)) await never();
  const failure = openFailure(error), boot = onBoot();
  if (boot) onAbortBoot();
  onReset();
  dispose(candidate, boot ? mount : undefined);
  delete host.dataset.mode;
  page.failed(next, failure, error);
}

/** `files` 는 도시의 자료, `places` 는 장소를 더할 때 쓰는 값이다. `page` 는 화면이 맡는 일이다.
 * sun: 지도에 건넬 시각 / region·settled: 열 구역과 그것이 정해지는 때 / refuses2d: 2D를 새 페이지로 열어야 하면 연다 / needsTiles: 조각 지도가 아니면 던질 말
 * starting·shown·failed·ended: 여는 막, 다 연 화면, 실패, 끝 / forget·restored: 장소 단추와 걷는 길을 비우고 되돌린다
 * chosen: 고른 장소 / fresh: 2D 주소가 뒤에 3D를 먼저 세워, 3D가 보던 자리를 잇지 않는지
 * coming: 지도를 만드는 동안 함께 받을 것을 시작한다 / make: 지도를 만든다 / prepare: 보여 주기 전에 마칠 준비 / whole: 보이는 조각이 모두 설 때까지 기다린다 / uncover: 막을 걷는다 / handOver: 끊긴 지도의 자리를 모드가 남긴다 */
export function mapOpening({ host, files, places, onBoot = () => false, page }) {
  // `arrival` 은 여는 중인 지도가 다 열리거나 그만둘 때 끝난다.
  let now = {}, parked, staged, loading, arrival, generation = 0, tileIndex, opened, kept;
  const standing = standTurn({ at: () => now, whole: page.whole, loading: () => loading, load: mode => { loading = mode; }, ended: () => page.ended?.(null) });
  const origins = new Map(), frame = () => tileFrame(tileIndex, opened);
  const originNow = () => now.data?.lite && origins.get(opened) || now.data?.manifest.originWgs84;
  const coords = point => { const origin = originNow(); return point && origin && centerOf(origin, point); }, follow = following(page);

  /** 2D 뒤에 남겨 둔 3D 지도를 다시 보인다. */
  async function unpark(keep, there) {
    const flat = opened === parked.opened ? follow.flat(now) : undefined, moved = flat && flat.data !== parked.data;
    if (keep) staged = { ...now, mount: host.firstElementChild };
    revealParked(host, parked.mount, now, keep);
    const { renderer, controller } = parked, { data, live, home } = moved ? flat : parked;
    now = { renderer, data, live, controller, home, mode: '3d' };
    opened = parked.opened; loading = parked = null;
    // 2D 지도를 보는 동안 바뀐 시각도 여기서 맞춘다.
    wake(renderer, page.sun('3d'));
    if (flat) follow.back(renderer, flat, moved, there);
    if (there) renderer.moveTo(data.places.landmarks, frame().point(there[1], there[0]));
    // 세워 둔 지도도 보일 조각이 아직 서지 않았으면 덮고 기다린다. 그 사이 다른 구로 옮겼으면 그 구의 장소를 적는다.
    if (!keep && !await standing.wait()) return undefined;
    page.returned?.(now.data, keep);
    if (!keep) page.ended?.(null);
    return renderer;
  }

  /** 여는 지도의 자료. 조각을 그리는 2D와 3D는 자료, 원점, 고른 장소를 함께 쓴다. 구역 하나만 그리는 지도는 자료를 따로 갖는다. `tiled` 는 조각을 그리는지다. */
  async function gather(tiled, stale, wide) {
    const goal = page.goal?.();
    if (tiled ? !now.data?.lite : now.data?.lite) {
      if (now.data && !now.data.lite) files.dropScene();
      now.data = now.live = undefined;
      page.forget?.();
    }
    // 새로 여는 조각 지도는 지금 구역을 원점으로 놓는다.
    if (tiled && !now.data) opened = page.region();
    if (!now.data) {
      await page.settled; if (wide) opened = page.region(); // 2D는 미션이 정한 구역에서 연다.
      const found = tiled ? await files.places(opened) : await files.scene(page.region());
      if (stale()) return;
      now.data = found;
      if (tiled) origins.set(opened, found.manifest.originWgs84);
    }
    if (tiled && kept) kept = movedView(kept, tileIndex, opened);
    if (now.live || !places) return;
    const step = await places.upcoming;
    if (stale()) return;
    const { data } = now, { live, finished } = places.augment(data, step, { ...places, index: tileIndex, opened, tiled });
    now.live = live;
    await finished();
    if (stale()) return;
    page.restored?.(goal && data.places.landmarks.find(place => place.id === goal));
  }

  /** 보여 준 지도가 끊기면 보던 자리를 남기고 페이지를 다시 연다. */
  const reopening = (candidate, watch, mount, signal) => makeReopener({
    origin: originNow(), region: opened, candidate, watch, mount, signal, handOver: page.handOver,
    onParked: (target, box) => { if (parked?.renderer !== target) return false; parked.controller.abort(); parked = null; dispose(target, box); return true; },
    isCurrent: target => now.renderer === target,
    onRebuild: there => { now.mode = null; choose('3d', false, there).catch(error => console.error(error)); },
  });

  /** 열지 못한 지도를 치우고 까닭을 알린다. */
  const fail = (reason, details) => handleOpenFailure(reason, {
    ...details, host, onBoot, page,
    hasRenderer: target => target ? now.renderer === target : Boolean(now.renderer),
    onRestore: before => { now = before; loading = null; },
    onAbortBoot: () => now.controller.abort(),
    onReset: () => { now.renderer = now.mode = loading = null; },
  });

  /** `keep` 은 지금 화면을 그대로 두고 그 뒤에서 여는 것이다. 바꾸는 막이 `commit` 이나 `rollback` 으로 끝낸다. `there` 는 열면서 볼 위도와 경도다. */
  function choose(next, keep = false, there) {
    // 여는 중인 지도를 다시 고르면 그 지도를 함께 기다린다.
    if (loading === next) return arrival;
    const run = open(next, keep, there);
    if (loading === next) arrival = run;
    return run;
  }
  async function open(next, keep, there) {
    if (!['2d', '3d'].includes(next) || (!keep && now.mode === next && now.renderer)) return;
    page.leaving?.();
    if (next === '2d' && page.refuses2d?.(now.renderer)) await never();
    const first = ++generation === 1, ticket = generation;
    standing.stop();
    if (next === '3d' && parked) return unpark(keep, there);
    if (next === '2d' && now.renderer?.mode?.battleReady) {
      parked = { ...now, opened, mount: host.firstElementChild };
      now.renderer.suspend(true);
    }
    const old = keep ? { ...now, mount: host.firstElementChild } : undefined;
    const from2d = Boolean(now.renderer?.wide), seen = keep ? undefined : follow.seen(now); // 뒤에서 여는 지도는 부르는 쪽이 자리를 정한다.
    if (seen && !there) there = coords(seen);
    if (!keep && !parked) now.controller?.abort();
    const controller = new AbortController(), { signal } = controller, stale = () => signal.aborted || ticket !== generation;
    // 3D 지도는 떠난 자리에서 다시 연다.
    if (now.renderer?.tiled && now.renderer.view) kept = { view: now.renderer.view(), opened };
    if (!keep && !parked) dispose(now.renderer);
    now = { ...now, renderer: null, mode: null, controller };
    loading = next;
    if (!keep) page.starting?.(next);
    const mount = document.createElement('div'); mount.className = 'surface';
    if (keep) { mount.classList.add('mode-staged'); host.append(mount); } else host.replaceChildren(mount);
    let candidate;
    const closed = next === '3d' && !keep && cameClosed(), watch = graphicsWatch(mount, signal);
    // 지도 코드는 자료를 받는 동안 함께 받는다.
    const coming = closed ? Promise.reject(watch.refuse()) : expecting(page.modules(next));
    coming.catch(() => {});
    try {
      if (!tileIndex && next === '3d' && (page.wantsTiles?.(keep) ?? true)) {
        const index = await files.load();
        if (stale()) return;
        tileIndex = index;
      }
      if (!tileIndex && next === '2d' && (page.wantsTiles?.(keep) ?? true)) tileIndex = await flatIndex(files);
      if (stale()) return;
      const tiled = next === '3d' && Boolean(tileIndex), wide = next === '2d' && Boolean(tileIndex), missing = !tiled && page.needsTiles?.(next);
      if (missing) throw new Error(missing);
      page.coming?.({ next, first, tiled, index: tileIndex, signal });
      const restoring = tiled && Boolean(kept);
      await gather(tiled || wide, stale, wide);
      if (stale()) return;
      const module = await coming;
      if (stale()) return;
      // 구역 하나만 그리는 2D 지도는 한꺼번에 그리므로 둘레를 기다린다. 3D 지도는 연 뒤에 더한다.
      const ring = next === '2d' && !wide ? await files.ring(page.region(), now.data) : undefined;
      if (stale()) return;
      candidate = await page.make(module, mount, { next, data: now.data, ring, signal, tiled, wide, index: tileIndex, opened, first, there, view: restoring && !keep && !from2d ? kept.view : undefined });
      if (stale()) { dispose(candidate); return; }
      watch.check();
      const work = page.prepare?.(candidate, { next, first, signal, left: () => watch.leaving });
      if (work) {
        await work;
        if (stale()) { dispose(candidate); return; }
        watch.check();
      }
      page.placed?.(candidate, now.data);
      if (restoring && !keep) candidate.restore?.(kept.view);
      const followed = follow.open(candidate, now.data, seen, from2d);
      now.renderer = candidate; now.mode = next;
      if (keep) staged = old;
      page.shown?.(candidate, { next, keep, first, tiled, wide, restoring: restoring || followed, signal, data: now.data, live: now.live });
      // 둘레가 먼 상자인 채로 막을 걷지 않는다.
      if (next === '3d' && !keep) await page.whole?.(candidate, signal, { left: () => watch.leaving });
      if (stale()) return;
      watch.check(); loading = null;
      page.uncover?.();
      if (candidate.flyingOver) await page.flying?.(candidate);
      if (stale()) return;
      page.opened?.(first);
      if (next === '3d') {
        reopened();
        const reopen = reopening(candidate, watch, mount, signal);
        watch.shown(reopen);
        stalledNotice(mount, signal, { ignored: () => now.renderer !== candidate || watch.leaving, reopen });
      }
      return candidate;
    } catch (reason) {
      await fail(reason, { next, candidate, old, mount, watch, closed, stale });
    } finally {
      page.ended?.(loading);
    }
  }

  return {
    choose, coords, frame,
    /** 여는 중인 지도가 보일 때까지 기다린다. 열지 못했거나 그 사이 다른 지도를 골랐으면 `false` 다. */
    async finished() {
      const ticket = generation;
      while (loading && ticket === generation) await Promise.allSettled([arrival, standing.last]);
      return ticket === generation && Boolean(now.renderer);
    },
    get renderer() { return now.renderer; },
    get mode() { return now.mode; },
    /** 조각 목록. 조각 지도를 열기 전에는 없다. */
    get index() { return tileIndex; },
    get loading() { return loading; },
    get signal() { return now.controller.signal; },
    get parked() { return Boolean(parked); },
    /** 지금 보는 지도. `ticket` 은 지도를 새로 열 때마다 달라진다. */
    view: () => ({ renderer: now.renderer, data: now.data, live: now.live, opened, ticket: generation }),
    /** 지금 보는 지도와 2D 뒤에 남겨 둔 지도. */
    views: () => parked ? [now, parked] : [now],
    /** 조각을 그리는 지도를 그대로 두고 고른 구역의 장소로 바꾼 뒤 그리로 옮긴다. 3D는 그 자리의 조각이 다 설 때까지 덮는다. 2D는 조각이 오는 대로 그린다. */
    moveTo(data, at) { now.data = data; now.renderer.moveTo(data.places.landmarks, at, true); files.dropScene(); files.dropRing(); files.keep(data.manifest.id, now.controller.signal); now.home = at; if (!now.renderer.wide) standing.move(true); },
    /** 카메라가 옮겨 간 자리의 조각이 다 설 때까지 덮는다. `moving` 은 그러는 중인지다. */
    stand: () => now.renderer?.wide ? undefined : standing.move(),
    get moving() { return standing.moving; },
    /** 뒤에서 연 지도를 보이고 앞의 지도를 치운다. */
    commit() {
      staged?.controller.abort();
      staged?.renderer.destroy();
      staged?.mount?.remove();
      staged = undefined;
      host.querySelector('.mode-staged')?.classList.remove('mode-staged');
    },
    /** 2D에서 무장고를 열려고 뒤에서 만든 3D 지도를 치우고 2D 지도로 되돌린다. 다음에 3D를 누르면 치운 지도를 쓴다. 되돌렸으면 지금 보는 지도다. */
    setAside() {
      if (!staged) return undefined;
      const mount = host.querySelector('.mode-staged');
      mount.classList.remove('mode-staged');
      mount.remove();
      now.renderer.suspend(true);
      parked = { renderer: now.renderer, data: now.data, live: now.live, controller: now.controller, opened, mount };
      const { mount: _, ...before } = staged;
      now = before; staged = undefined;
      return now;
    },
    /** 뒤에서 연 지도를 치우고 앞의 지도로 돌아간다. 돌아갔으면 그 종류를 돌려준다. */
    rollback() {
      if (!staged) return undefined;
      dispose(now.renderer);
      host.querySelector('.mode-staged')?.remove();
      const { mount: _, ...before } = staged;
      now = before; staged = undefined;
      return now.mode;
    },
    /** 페이지를 떠난다. 같은 웹 프로세스에서 다음 화면이 열려도 앞 지도의 GPU·작업자·캔버스가 남지 않게 모두 정리한다. */
    leave() {
      generation++;
      now.controller?.abort();
      dispose(now.renderer);
      now.renderer = now.mode = null;
      if (parked) {
        parked.controller?.abort();
        dispose(parked.renderer, parked.mount);
        parked = null;
      }
      if (staged) {
        staged.controller?.abort();
        dispose(staged.renderer, staged.mount);
        staged = undefined;
      }
    },
  };
}
