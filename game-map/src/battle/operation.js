// 정본: [목적지와 경유지](../../../design/BATTLE-CANON.md#목적지와-경유지)
import { epsg5186 } from '../mapped/tile-index.js';
import { course, courseReady, dropCourses } from './argos-course.js';
import { argosPlans } from './argos-plans.js';
import { readNavigationProgress } from './argos-run.js';
import { roadSession } from './road-session.js';
import { mapPlaces } from './navigation-map-places.js';
import { requestPlans, routeAnswers } from './operation/answers.js';
import { departureCountdown } from './operation/countdown.js';
import { routeDraft } from './operation/draft.js';
import { mapGestures } from './operation/gestures.js';
import { operationMap } from './operation/map-view.js';
import { operationPage } from './operation/page.js';
import { operationPanel } from './operation/panel.js';
import { operationPins } from './operation/pins.js';
import { defaultOrigin, encodeStop, operationStops, presetsFromStart, readOperation } from './operation-plan.js';
import { battleStorage } from '../shared/storage.js';
import { openTickerCopy } from './copy/ticker.js';
import { languageList, openLanguage, placeName, relabel, say } from '../shared/copy/index.js';
import '../pick-list.css';
import './operation.css';

export { courseReady };

/** 도로망의 좌표로 옮기는 틀. 원점은 조각 격자의 북서쪽 모서리다. */
export function operationFrame(index) {
  const { west, north } = index.grid;
  return { point(lon, lat) {
    const [east, y] = epsg5186(lon, lat);
    return [east - west, north - y];
  } };
}

/** 고를 수 있는 길과 미리 잰 거리. 도로망을 새로 구워 길이 끊긴 코스는 빼고 한 번 더 묻는다. */
async function routedPlans(roads, frame, again = true) {
  const argos = argosPlans(frame), first = defaultOrigin(argos);
  const plans = [...presetsFromStart(argos, first), { id: 'custom', stops: operationStops([], first, argos) }];
  const defaults = await requestPlans(roads, first, plans);
  const cut = plans.filter(({ stops }, i) => !Number.isFinite(defaults.routes?.[i]?.metres) || defaults.routes[i].paths?.length !== stops.length).map(({ id }) => id);
  if (!cut.length || !again || cut.includes('custom')) return { argos, first, plans, defaults };
  console.error('길이 이어지지 않아 뺀 코스: ' + cut.join(', '));
  dropCourses(cut);
  return routedPlans(roads, frame, false);
}

export async function prepareOperation({ index, base, signal, city }) {
  signal?.throwIfAborted();
  const frame = operationFrame(index), roads = roadSession(base);
  signal?.addEventListener('abort', roads.close, { once: true });
  try {
    const [raster, dongs, { argos, first, plans, defaults }] = await Promise.all([
      roads.picture(), roads.dongs([0, 0]), routedPlans(roads, frame), openLanguage(), openTickerCopy(signal),
    ]);
    signal?.throwIfAborted();
    if (!dongs || !raster?.image || !raster.large || defaults.snapped?.length !== 2 ||
        !defaults.snapped.every(Number.isFinite) || defaults.routes?.length !== plans.length ||
        !defaults.routes.every((route, i) => Number.isFinite(route.metres) && route.paths?.length === plans[i].stops.length)) {
      throw new Error('서울 작전 지도와 경로를 준비하지 못했습니다.');
    }
    const assets = { frame, argos, first, roads, raster, dongs, defaults, origin: defaults.snapped, signal, openOperation };
    if (city) prepareOperationScreen(assets, city);
    performance.mark('작전 지도 준비 완료');
    return assets;
  } catch (error) {
    signal?.removeEventListener('abort', roads.close);
    roads.close();
    throw error;
  }
}

// 메뉴 전에 실제 화면 크기로 작전 지도를 그린다. 카운트다운과 출발지 미리보기는 열 때 시작한다.
export function prepareOperationScreen(assets, city) {
  assets.signal?.throwIfAborted();
  if (assets.panel) return;
  const panel = makeOperation(assets, city);
  try {
    panel.prepare();
  } catch (error) {
    panel.dispose();
    throw error;
  }
  assets.panel = panel;
  assets.releasePanel = () => {
    assets.signal?.removeEventListener('abort', assets.releasePanel);
    assets.panel?.dispose();
    assets.panel = undefined;
    assets.releasePanel = undefined;
  };
  assets.signal?.addEventListener('abort', assets.releasePanel, { once: true });
}

export async function openOperation({ index, city, base, center, preview, prepared, cancelled, armory, launch, immediate, signal }) {
  const own = !prepared || prepared.signal?.aborted;
  await courseReady();
  const assets = own ? await prepareOperation({ index, base }) : prepared;
  let screen;
  try {
    if (cancelled?.()) return;
    if (!center && assets.panel) {
      screen = assets.panel;
      assets.panel = undefined;
    }
    assets.releasePanel?.();
    screen ??= makeOperation(assets, city, center);
    return await screen.open(preview, armory, launch, immediate, signal);
  } finally {
    try { screen?.dispose(); }
    finally { if (own) assets.roads.close(); }
  }
}

function makeOperation({ frame, argos, first, roads, raster, dongs, defaults }, city, center) {
  const presets = new Map(argos.candidates.map(stop => [stop.id, stop]));
  let storage;
  try { storage = localStorage; } catch {}
  let saved = readOperation(storage), progress = readNavigationProgress(storage, presets), openArmory, launching, immediateLaunch, result;
  const initial = center ? { at: frame.point(center[1], center[0]), name: '지금 자리' } : first;
  const controller = new AbortController(), { signal } = controller;
  const dialog = operationPage(), find = selector => dialog.querySelector(selector);
  relabel(dialog);
  find('[data-close]').before(languageList('operation-language', signal, battleStorage()));
  const draft = routeDraft({ argos, initial }), visited = id => !draft.fresh && Boolean(progress.visits[id]);
  // 자동 출발은 을지로3가로 간다. 세는 동안에는 그 자리만 짓고, 화면을 건드려 멈추면 고른 자리를 짓는다.
  let counting = true;
  // 준비가 끝나기 전에 누른 `출발`. 준비가 끝나면 바로 떠나고, 고른 길이 바뀌면 잊는다.
  let wanted = false;
  const answers = routeAnswers({ roads, first, defaults, draft, signal, counting: () => counting, answered: draw, lost() { again(); panel.draw(); },
    // 고른 자리를 다 지을 때까지 출발 단추를 끄고, 지은 만큼 단추 아래 줄을 채운다.
    built(onlyPart) {
      panel.fill(answers.elsewhere ? 0 : answers.landing.part);
      if (onlyPart) return;
      if (answers.landing.failed) again();
      panel.draw();
      if (wanted) leave();
    } });
  function again() {
    wanted = false;
    countdown.stop();
    panel.write(say('경로를 찾지 못했습니다. 출발점을 다시 선택하세요.'));
  }
  const view = operationMap({ canvas: find('canvas'), raster, places: mapPlaces(city, frame, [0, 0]), presets: argos.candidates, visited,
    route: () => ({ paths: answers.row()?.paths, from: answers.snapped ?? draft.origin.at }),
    over: [find('.operation-zoom'), find('.operation-log')], drawn: (place, onMap, size) => pins.draw(place, answers.snapped ?? draft.origin.at, onMap, size) });
  const panel = operationPanel({ find, draft, answers, saved: () => saved, quiet: () => countdown.quiet(), select(id) { wanted = false; draft.select(id); draw(); }, grown: view.coverChanged });
  const pins = operationPins({ box: find('.operation-pins'), marker: find('.operation-origin'), candidates: argos.candidates, draft, visited, pick });
  const countdown = departureCountdown({ write: panel.write, signal,
    building: () => !immediateLaunch?.() && answers.landing.busy, waiting: () => panel.write('> ' + say('{NAME} 준비 중', { NAME: placeName(first.name) })),
    stopped() {
      if (counting) { counting = false; answers.again(); panel.draw(); }
      panel.showSelection();
    },
    expire() {
      const auto = argos.plans.findIndex(({ id }) => id === course.autoPlan);
      deploy(first, presetsFromStart(argos, first)[auto], defaults.snapped, defaults.routes[auto], true);
    } });
  const measure = new ResizeObserver(view.resize);
  addEventListener('lq:language', () => { pins.name(); if (answers.plans) draw(); }, { signal });

  function draw() { panel.draw(); view.paint(); }
  function compute() { wanted = false; answers.ask(); draw(); }
  function pick(stop) { if (draft.pick(stop)) compute(); }
  function deploy(start, plan, at, route, auto = false) {
    const next = route.paths.flat().find(point => Math.hypot(point[0] - at[0], point[1] - at[1]) >= 1);
    result = { fresh: draft.fresh, automatic: auto, origin: { id: start.id, at, name: start.name },
      plan: plan.id, stops: plan.stops.map(encodeStop), names: plan.stops.map(stop => stop.name),
      metres: route.metres, yaw: next ? Math.atan2(next[0] - at[0], next[1] - at[1]) : Math.PI };
    // 누른 그 자리에서 로딩 화면의 소리를 켠다. 뒤로 미루면 iOS가 소리를 막는다.
    launching?.();
    dialog.close();
  }
  dialog.addEventListener('pointerdown', countdown.touched, true);
  dialog.addEventListener('keydown', countdown.touched, true);
  mapGestures({ canvas: find('canvas'), view, touched: countdown.touched, tap(a, b, finger) {
    const stop = finger && pins.near(a, b);
    if (stop) { pick(stop); return; }
    const at = !draft.customMode && view.ground(a, b);
    if (at) pick({ at, name: dongs?.name(dongs.at(...at)) || '출발점' });
  } });
  find('.operation-zoom').firstElementChild.onclick = () => view.zoom(1.4);
  find('.operation-zoom').lastElementChild.onclick = () => view.zoom(1 / 1.4);
  find('[data-close]').onclick = () => dialog.close();
  const armoryTab = find('[data-armory-tab]');
  armoryTab.onclick = async () => {
    if (armoryTab.disabled) return;
    wanted = false;
    answers.landing.forget();
    armoryTab.disabled = true;
    // 무장고는 전투의 전차를 보이므로 작전 지도는 그동안 비켜 둔다.
    dialog.dataset.armory = '';
    try { await openArmory(answers.snapped ?? draft.origin.at); }
    catch (error) { console.error(error); }
    finally {
      delete dialog.dataset.armory;
      armoryTab.disabled = false;
      if (!signal.aborted && dialog.open) {
        answers.again();
        panel.draw();
      }
    }
  };
  find('[data-origin]').onclick = () => { draft.editOrigin(); draw(); };
  find('[data-clear]').onclick = () => { draft.clear(); compute(); };
  function leave() {
    if (find('[data-go]').disabled) return;
    // 오프닝이 준비된 상태면 출발을 누른 같은 손짓에서 오프닝을 열고, 남은 출발지 준비는 오프닝 뒤에서 이어간다.
    const instant = Boolean(immediateLaunch?.() && answers.snapped && Number.isFinite(answers.row()?.metres) && !answers.landing.failed);
    wanted = !instant && !answers.ready;
    if (!wanted) deploy(draft.origin, answers.plans[draft.at], answers.snapped, answers.row());
  }
  find('[data-go]').onclick = leave;
  find('[data-resume]').onclick = () => { if (saved) { draft.resume(saved); compute(); } };
  find('[data-fresh]').onclick = () => { draft.restart(); compute(); };
  return {
    prepare() {
      dialog.dataset.preparing = '';
      dialog.inert = true;
      find('.operation-session').hidden = !saved;
      document.body.append(dialog);
      compute();
      view.resize();
      view.checkSize();
      view.checkPicture();
      performance.mark('작전 화면 첫 그림');
    },
    open(onPreview, onArmory, onLaunch, onImmediate, leaving) {
      counting = true;
      wanted = false;
      answers.follow(onPreview);
      openArmory = onArmory;
      launching = onLaunch;
      immediateLaunch = onImmediate;
      find('.operation-tabs').hidden = !onArmory;
      // 첫 화면을 보는 사이 다른 탭에서 출발점이나 방문 기록이 바뀔 수 있다.
      const recent = readNavigationProgress(storage, presets);
      const changed = argos.candidates.some(stop => Boolean(progress.visits[stop.id]) !== Boolean(recent.visits[stop.id]));
      progress = recent;
      saved = readOperation(storage);
      find('.operation-session').hidden = !saved;
      if (!dialog.isConnected) document.body.append(dialog);
      if (!answers.plans) compute();
      else {
        answers.again();
        // 미리 그린 화면의 출발 단추는 켜져 있다. 자리를 다 지을 때까지 끈다.
        panel.draw();
        if (changed) view.paint();
      }
      dialog.inert = false;
      delete dialog.dataset.preparing;
      dialog.showModal();
      measure.observe(find('.operation-map'));
      countdown.start();
      performance.mark('작전 화면 열기');
      return new Promise(resolve => {
        const stopped = () => { countdown.dispose(); resolve(); };
        const confirmed = () => { leaving?.removeEventListener('abort', stopped); resolve(result); };
        dialog.addEventListener('close', confirmed, { once: true, signal });
        if (leaving?.aborted) stopped(); else leaving?.addEventListener('abort', stopped, { once: true });
      });
    },
    dispose() {
      answers.landing.forget();
      countdown.dispose();
      controller.abort();
      measure.disconnect();
      dialog.remove();
      view.dispose();
    },
  };
}
