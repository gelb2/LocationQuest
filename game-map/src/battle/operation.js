// 정본: [목적지와 경유지](../../../design/BATTLE-CANON.md#목적지와-경유지)
import { epsg5186 } from '../mapped/tile-index.js';
import { argosPlans, finalColor, routeDistance } from './argos-plans.js';
import { readNavigationProgress } from './argos-run.js';
import { roadSession } from './road-session.js';
import { mapDongLabels } from './navigation-map-labels.js';
import { fitMap, mapPlaces } from './navigation-map-places.js';
import { defaultOrigin, encodeStop, holdWhileHidden, operationClock, operationLog, operationStops, presetsFromStart, readOperation, restoreStops, stopToRoad } from './operation-plan.js';
import { battleStorage } from './storage.js';
import { argosLine } from './copy/argos.js';
import { openTickerCopy } from './copy/ticker.js';
import { languageList, openLanguage, placeName, relabel, say, stopCount } from './copy/index.js';
import '../pick-list.css';
import './operation.css';

const routeIds = ['short', 'middle', 'long', 'custom'];

function operationFrame(index) {
  const { west, north } = index.grid;
  return { point(lon, lat) {
    const [east, y] = epsg5186(lon, lat);
    return [east - west, north - y];
  } };
}

const requestPlans = (roads, from, plans) => roads.request({
  from: from.at, plans: plans.map(plan => plan.stops.map(stopToRoad)),
});

export async function prepareOperation({ index, base, signal, city }) {
  signal?.throwIfAborted();
  const frame = operationFrame(index);
  const argos = argosPlans(frame), first = defaultOrigin(argos);
  const plans = [...presetsFromStart(argos, first), { id: 'custom', stops: [argos.final] }];
  const roads = roadSession(base);
  signal?.addEventListener('abort', roads.close, { once: true });
  try {
    const [raster, dongs, defaults] = await Promise.all([
      roads.picture(), roads.dongs([0, 0]), requestPlans(roads, first, plans), openLanguage(), openTickerCopy(signal),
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

export async function openOperation({ index, city, base, center, preview, prepared, cancelled, armory }) {
  const own = !prepared || prepared.signal?.aborted;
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
    return await screen.open(preview, armory);
  } finally {
    try { screen?.dispose(); }
    finally { if (own) assets.roads.close(); }
  }
}

function makeOperation({ frame, argos, first, roads, raster, dongs, defaults }, city, center) {
  const presets = new Map(argos.candidates.map(stop => [stop.id, stop]));
  let storage;
  try { storage = localStorage; } catch {}
  let saved = readOperation(storage), progress = readNavigationProgress(storage, presets);
  const initial = center ? { at: frame.point(center[1], center[0]), name: '지금 자리' } : first;
  const controller = new AbortController();
  const dialog = document.createElement('dialog');
  dialog.className = 'argos-operation'; dialog.dataset.tongue = ''; dialog.setAttribute('aria-labelledby', 'argos-operation-title');
  dialog.innerHTML = `
    <header><h2 id="argos-operation-title" data-say="ARGOS 투입"></h2><div class="operation-tabs" hidden>
      <button type="button" aria-pressed="true" data-say="작전 경로"></button><button type="button" data-armory-tab aria-pressed="false" data-say="무장고"></button>
    </div><div class="operation-session" hidden>
      <button type="button" data-resume data-say="이어서"></button><button type="button" data-fresh data-say="처음부터"></button>
    </div><button type="button" data-close data-say-label="닫기">×</button></header>
    <div class="operation-layout">
      <div class="operation-map"><canvas data-say-label="서울 작전 지도"></canvas><div class="operation-pins"></div>
        <span class="operation-origin" aria-hidden="true"></span><div class="operation-log" role="status"></div>
        <div class="operation-zoom"><button type="button" data-say-label="지도 확대">+</button><button type="button" data-say-label="지도 축소">−</button></div>
      </div>
      <section class="operation-controls" data-say-label="작전 경로">
        <div class="operation-edit"><button type="button" data-origin data-say="출발점"></button><strong></strong><button type="button" data-clear data-say="지우기" hidden></button></div>
        <div class="operation-plans" role="group" data-say-label="경로"></div>
        <footer><button type="button" data-go data-say="출발" disabled></button></footer>
      </section>
    </div>`;
  const find = selector => dialog.querySelector(selector);
  relabel(dialog);
  find('[data-close]').before(languageList('operation-language', controller.signal, battleStorage()));
  const canvas = find('canvas'), ctx = canvas.getContext('2d');
  const map = find('.operation-map'), marker = find('.operation-origin'), log = find('.operation-log'), go = find('[data-go]');
  const originButton = find('[data-origin]'), clear = find('[data-clear]');
  const places = mapPlaces(city, frame, [0, 0]), visited = id => !fresh && Boolean(progress.visits[id]);
  const desktop = matchMedia('(min-width: 970px) and (min-height: 600px) and (pointer: fine)');
  const labels = mapDongLabels(ctx, places, argos.candidates, visited);
  let desktopLabels;
  let clock, preview;
  let origin = initial, fresh = false, selected = 'middle', custom = [], resumed, rows, snapped, result, customMode = false;
  let openArmory, currentId = 0, expired = false, timer, failed = false, fit = 1, scale = 1, x = 0, z = 0, width = 0, height = 0, over = [], logHeight = 0;
  const choices = ['짧은 길', '중간 길', '긴 길', '직접 짜기'].map((title, i) => {
    const button = document.createElement('button');
    button.type = 'button'; button.dataset.plan = routeIds[i];
    const name = document.createElement('b'), detail = document.createElement('span'), list = document.createElement('small');
    name.dataset.say = title; name.textContent = say(title); button.append(name, detail, list); find('.operation-plans').append(button);
    button.addEventListener('click', () => {
      selected = routeIds[i]; customMode = selected === 'custom';
      drawChoices(); paint();
    });
    return { button, detail, list };
  });
  const pins = argos.candidates.map(stop => {
    const button = document.createElement('button');
    button.type = 'button'; button.dataset.place = stop.id;
    if (stop.final) button.style.setProperty('--final-pin', finalColor);
    button.addEventListener('click', () => pick(stop));
    find('.operation-pins').append(button);
    return { button, stop };
  });
  function namePins() {
    for (const { button, stop } of pins) {
      button.textContent = placeName(stop.name);
      if (stop.final) button.setAttribute('aria-label', say('{NAME} · 최종 목적지', { NAME: placeName(stop.name) }));
    }
  }
  namePins();
  addEventListener('lq:language', () => { namePins(); if (plans) { drawChoices(); paint(); } }, { signal: controller.signal });
  const onMap = ([a, b]) => [(a - x) * scale, (b - z) * scale];
  function placeElement(element, at) {
    const [a, b] = onMap(at);
    element.style.left = a + 'px'; element.style.top = b + 'px';
    element.hidden = a < 0 || a > width || b < 0 || b > height;
  }
  function paint() {
    if (!raster || !width || !height) return;
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    ctx.fillStyle = '#141d1b'; ctx.fillRect(0, 0, width, height);
    const [a, b, c, d] = raster.bounds, [left, top] = onMap([a, b]);
    ctx.drawImage(raster.large, left, top, (c - a) * scale, (d - b) * scale);
    const paths = rows?.[routeIds.indexOf(selected)]?.paths;
    if (paths?.length) {
      ctx.beginPath(); ctx.strokeStyle = '#ffae67'; ctx.lineWidth = 2.5;
      ctx.moveTo(...onMap(snapped));
      for (const leg of paths) for (const [a, b] of leg) ctx.lineTo((a - x) * scale, (b - z) * scale);
      ctx.stroke();
    }
    // 이름은 길 위에 적고, 점과 출발점 표식을 피한다.
    const at = snapped ?? origin.at, size = pinSize();
    const names = desktop.matches ? desktopLabels ??= mapDongLabels(ctx, places, argos.candidates, visited, true) : labels;
    names.draw(x, z, scale, width, height, -1, -1, Math.max(1.2, scale / fit), size, at, over);
    find('.operation-pins').style.setProperty('--pin', size + 'px');
    placeElement(marker, at);
    for (const { button, stop } of pins) {
      placeElement(button, stop.at);
      button.classList.toggle('visited', !fresh && Boolean(progress.visits[stop.id]));
      button.setAttribute('aria-pressed', String(customMode ? custom.some(item => item.id === stop.id) : origin.id === stop.id));
    }
    spreadHits(pins, size);
  }
  /** 점의 지름. 가장 가까운 두 점이 겹치지 않게 18px에서 9px까지 줄인다. */
  function pinSize() {
    let near = Infinity;
    for (const [i, { stop }] of pins.entries()) for (const { stop: other } of pins.slice(i + 1)) near = Math.min(near, Math.hypot(stop.at[0] - other.at[0], stop.at[1] - other.at[1]));
    return Math.max(9, Math.min(18, Math.floor(near * scale) - 1));
  }
  /** 손가락으로 누른 자리에서 22px 안의 가장 가까운 점. */
  function nearestPin(a, b) {
    let found, least = 22;
    for (const each of pins) {
      const [left, top] = onMap(each.stop.at), far = Math.hypot(left - a, top - b);
      if (far < least) { least = far; found = each.stop; }
    }
    return found;
  }
  /** 점마다 누르는 원의 지름. 가장 가까운 점까지의 거리를 넘지 않아 원끼리 겹치지 않고, 원 안에서는 늘 그 점이 가장 가깝다. */
  function spreadHits(list, size) {
    const at = list.map(({ stop }) => onMap(stop.at));
    for (const [i, { button }] of list.entries()) {
      let room = 44;
      for (const [j, [a, b]] of at.entries()) if (j !== i) room = Math.min(room, Math.hypot(a - at[i][0], b - at[i][1]));
      button.style.setProperty('--hit', Math.max(size, Math.floor(room)) + 'px');
    }
  }
  /** 지도 위에 놓인 확대 단추와 작전 기록. 이름은 이 자리를 피한다. */
  function keepClear() {
    logHeight = log.offsetHeight;
    over = [find('.operation-zoom'), log].map(({ offsetLeft: left, offsetTop: top, offsetWidth, offsetHeight }) => ({ left: left - 3, top: top - 3, right: left + offsetWidth + 3, bottom: top + offsetHeight + 3 }));
  }
  function write(lines) {
    if (log.textContent === lines.join('')) return;
    log.replaceChildren(...lines.map(line => { const row = document.createElement('div'); row.textContent = line; return row; }));
    if (width && log.offsetHeight !== logHeight) { keepClear(); paint(); }
  }
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const pixels = Math.round(w * devicePixelRatio), lines = Math.round(h * devicePixelRatio);
    if (width === w && height === h && canvas.width === pixels && canvas.height === lines) return;
    width = w; height = h;
    keepClear();
    canvas.width = pixels; canvas.height = lines;
    let a, b;
    [fit, scale, a, b] = fitMap(raster.bounds, [0, 0], width, height, {}, undefined);
    // 휴대폰처럼 좁아 점이 서로 겹치면 열두 장소와 출발점이 차는 범위로 연다. 가장자리에는 이름이 들어갈 자리를 둔다.
    if (pinSize() < 18) {
      const stops = [...pins.map(({ stop }) => stop.at), origin.at], [left, right] = [Math.min, Math.max].map(pick => pick(...stops.map(at => at[0]))), [top, bottom] = [Math.min, Math.max].map(pick => pick(...stops.map(at => at[1])));
      scale = Math.max(scale, Math.min((width - 130) / (right - left), (height - 64) / (bottom - top)));
      a = (left + right) / 2; b = (top + bottom) / 2 - 6 / scale;
    }
    x = a - width / (2 * scale); z = b - height / (2 * scale);
    paint();
  }
  const measure = new ResizeObserver(resize);
  const pointer = new Map();
  let panned = false;
  function zoom(amount, a = width / 2, b = height / 2) {
    const next = Math.max(fit * .9, Math.min(fit * 12, scale * amount));
    x += a * (1 / scale - 1 / next); z += b * (1 / scale - 1 / next); scale = next;
    paint();
  }
  canvas.addEventListener('wheel', event => {
    event.preventDefault(); input();
    if (raster) zoom(Math.exp(-event.deltaY * .002), event.offsetX, event.offsetY);
  }, { passive: false });
  find('.operation-zoom').firstElementChild.onclick = () => { if (raster) zoom(1.4); };
  find('.operation-zoom').lastElementChild.onclick = () => { if (raster) zoom(1 / 1.4); };
  canvas.onpointerdown = event => {
    if (!raster || event.button !== 0) return;
    if (!pointer.size) panned = false;
    if (pointer.size >= 2) return;
    canvas.setPointerCapture(event.pointerId);
    pointer.set(event.pointerId, [event.offsetX, event.offsetY]);
  };
  canvas.onpointermove = event => {
    const previous = pointer.get(event.pointerId);
    if (!previous) return;
    const [a, b] = previous, dx = event.offsetX - a, dy = event.offsetY - b;
    if (!panned && pointer.size === 1 && Math.hypot(dx, dy) < 5) return;
    panned = true;
    if (pointer.size === 2) {
      const other = [...pointer.values()].find(value => value !== previous);
      const distance = Math.hypot(a - other[0], b - other[1]);
      if (distance > 2) zoom(Math.hypot(event.offsetX - other[0], event.offsetY - other[1]) / distance, (a + other[0]) / 2, (b + other[1]) / 2);
    } else { x -= dx / scale; z -= dy / scale; paint(); }
    pointer.set(event.pointerId, [event.offsetX, event.offsetY]);
  };
  canvas.onpointercancel = event => pointer.delete(event.pointerId);
  canvas.onpointerup = event => {
    if (!pointer.delete(event.pointerId) || panned) return;
    const stop = event.pointerType === 'touch' && nearestPin(event.offsetX, event.offsetY);
    if (stop) { input(); pick(stop); return; }
    if (customMode) return;
    const at = [x + event.offsetX / scale, z + event.offsetY / scale];
    if (at[0] < raster.bounds[0] || at[0] > raster.bounds[2] || at[1] < raster.bounds[1] || at[1] > raster.bounds[3]) return;
    pick({ at, name: dongs?.name(dongs.at(...at)) || '출발점' });
  };
  function pick(stop) {
    if (!customMode) { origin = stop; resumed = undefined; }
    else if (stop.id === argos.final.id || stop.id === origin.id) return;
    else if (custom.some(item => item.id === stop.id)) custom = custom.filter(item => item.id !== stop.id);
    else custom.push(stop);
    if (customMode && resumed?.plan === 'custom') resumed = undefined;
    compute();
  }
  let plans;
  let previewed;
  function prepareOrigin(at = origin.at) {
    if (!preview || previewed === at) return;
    previewed = at;
    preview(at);
  }
  function compute() {
    const stops = resumed?.plan === 'custom' ? resumed.stops : operationStops(custom, origin, argos.final);
    plans = [...presetsFromStart(argos, origin, resumed), { id: 'custom', stops }];
    rows = snapped = undefined;
    failed = false;
    const id = ++currentId;
    if (origin === first && !resumed && custom.length === 0) {
      snapped = defaults.snapped;
      rows = defaults.routes;
      prepareOrigin(snapped);
    } else {
      prepareOrigin();
      requestPlans(roads, origin, plans).then(data => {
        if (id !== currentId || controller.signal.aborted) return;
        snapped = data.snapped; rows = data.routes; prepareOrigin(snapped); drawChoices(); paint();
      }, () => {
        if (id !== currentId || controller.signal.aborted) return;
        failed = true;
        clock.stop(); clearInterval(timer);
        write([say('경로를 찾지 못했습니다. 출발점을 다시 선택하세요.')]);
        drawChoices();
      });
    }
    drawChoices(); paint();
  }
  function drawChoices() {
    clear.hidden = !customMode;
    originButton.setAttribute('aria-pressed', String(!customMode));
    if (saved) {
      find('[data-resume]').setAttribute('aria-pressed', String(Boolean(resumed)));
      find('[data-fresh]').setAttribute('aria-pressed', String(fresh));
    }
    find('.operation-edit strong').textContent = placeName(origin.name);
    for (const [i, { button, detail, list }] of choices.entries()) {
      const stops = plans[i].stops, metres = rows?.[i]?.metres;
      button.setAttribute('aria-pressed', String(routeIds[i] === selected));
      detail.textContent = Number.isFinite(metres) ? routeDistance(metres) + ' · ' + stopCount(stops.length) : say(rows || failed ? '경로 없음' : '계산 중');
      list.textContent = stops.map(stop => placeName(stop.name)).join(' → ');
    }
    go.disabled = !Number.isFinite(rows?.[routeIds.indexOf(selected)]?.metres);
    showSelection();
  }
  function showSelection() {
    if (!clock || failed || expired || clock.read(performance.now()) !== undefined) return;
    const i = routeIds.indexOf(selected), metres = rows?.[i]?.metres;
    const text = Number.isFinite(metres) ? operationLog({ origin, names: plans[i].stops.map(stop => stop.name), metres })
      : [argosLine('origin', { NAME: placeName(origin.name) })];
    write(text);
  }
  function updateClock() {
    const left = clock.read(performance.now());
    if (left === undefined) {
      showSelection();
      return;
    }
    if (left > 0) {
      write([argosLine('awaiting', { N: left })]);
      return;
    }
    expired = true; clock.stop(); clearInterval(timer);
    write([argosLine('automatic')]);
    deploy(first, presetsFromStart(argos, first)[1], defaults.snapped, defaults.routes[1], true);
  }
  function deploy(start, plan, at, route, auto = false) {
    const next = route.paths.flat().find(point => Math.hypot(point[0] - at[0], point[1] - at[1]) >= 1);
    result = { fresh, automatic: auto, origin: { id: start.id, at, name: start.name },
      plan: plan.id, stops: plan.stops.map(encodeStop), names: plan.stops.map(stop => stop.name),
      metres: route.metres, yaw: next ? Math.atan2(next[0] - at[0], next[1] - at[1]) : Math.PI };
    dialog.close();
  }
  function input() { if (!expired) { clock.stop(); clearInterval(timer); showSelection(); } }
  dialog.addEventListener('pointerdown', input, true);
  dialog.addEventListener('keydown', input, true);
  find('[data-close]').onclick = () => dialog.close();
  const armoryTab = find('[data-armory-tab]');
  armoryTab.onclick = async () => {
    if (armoryTab.disabled) return;
    armoryTab.disabled = true;
    // 무장고는 전투의 전차를 보이므로 작전 지도는 그동안 비켜 둔다.
    dialog.dataset.armory = '';
    try { await openArmory(snapped ?? origin.at); }
    catch (error) { console.error(error); }
    finally { delete dialog.dataset.armory; armoryTab.disabled = false; }
  };
  originButton.onclick = () => { customMode = false; drawChoices(); paint(); };
  clear.onclick = () => { custom = []; if (resumed?.plan === 'custom') resumed = undefined; compute(); };
  go.onclick = () => {
    if (!go.disabled) {
      const i = routeIds.indexOf(selected);
      deploy(origin, plans[i], snapped, rows[i]);
    }
  };
  find('[data-resume]').onclick = () => {
    if (!saved) return;
    fresh = false; origin = saved.origin;
    resumed = { plan: saved.plan, stops: restoreStops(saved.stops, origin, presets) };
    custom = saved.plan === 'custom' ? resumed.stops.slice(0, -1) : [];
    selected = saved.plan; customMode = selected === 'custom'; compute();
  };
  find('[data-fresh]').onclick = () => { fresh = true; origin = initial; selected = 'middle'; customMode = false; custom = []; resumed = undefined; compute(); };
  return {
    prepare() {
      dialog.dataset.preparing = '';
      dialog.inert = true;
      find('.operation-session').hidden = !saved;
      document.body.append(dialog);
      compute();
      resize();
      if (!width || !height) throw new Error('작전 지도의 크기를 구할 수 없습니다.');
      // 숨은 캔버스의 도로·지명 그리기가 첫 클릭까지 밀리지 않도록 여기서 첫 화소를 읽는다.
      if (!ctx.getImageData(0, 0, 1, 1).data[3]) throw new Error('작전 지도의 첫 그림을 그리지 못했습니다.');
      performance.mark('작전 화면 첫 그림');
    },
    open(onPreview, onArmory) {
      preview = onPreview;
      openArmory = onArmory;
      find('.operation-tabs').hidden = !onArmory;
      // 첫 화면을 보는 사이 다른 탭에서 출발점이나 방문 기록이 바뀔 수 있다.
      const recent = readNavigationProgress(storage, presets);
      const changed = pins.some(({ stop }) => Boolean(progress.visits[stop.id]) !== Boolean(recent.visits[stop.id]));
      progress = recent;
      saved = readOperation(storage);
      find('.operation-session').hidden = !saved;
      if (!dialog.isConnected) document.body.append(dialog);
      if (!plans) compute();
      else {
        prepareOrigin(snapped);
        if (changed) paint();
      }
      dialog.inert = false;
      delete dialog.dataset.preparing;
      dialog.showModal();
      measure.observe(map);
      clock = operationClock(performance.now());
      holdWhileHidden(clock, document, controller.signal);
      updateClock();
      timer = setInterval(updateClock, 100);
      performance.mark('작전 화면 열기');
      return new Promise(resolve => dialog.addEventListener('close', () => resolve(result), { once: true }));
    },
    dispose() {
      clearInterval(timer);
      controller.abort();
      measure.disconnect();
      dialog.remove();
      canvas.width = canvas.height = 0;
    },
  };
}
