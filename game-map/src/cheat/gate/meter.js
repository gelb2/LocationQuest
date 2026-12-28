// 정본: [치트 검증판](../../../../design/BATTLE-CANON.md#치트-검증판)
import { field } from '../../../../game-mode/src/field/hook.js';
import { composing } from '../../battle/shadow.js';
import { aside } from '../../shared/draw-counts.js';

const samples = 32768, gaps = new Float64Array(samples), calls = new Uint32Array(samples), triangles = new Uint32Array(samples), works = new Float64Array(samples), draws = new Float64Array(samples), squads = new Float64Array(samples), busies = new Float64Array(samples), redrawn = new Uint8Array(samples), shades = new Uint32Array(samples), shadeTriangles = new Uint32Array(samples);

/** 프레임 간격과 그리기·호위전차 계산에 든 시간, 드로우콜, 메모리를 잰다. `dimmed()` 는 효과를 화면에서 뺐는지, `metered()` 는 게임의 FPS 표시가 켜져 있는지다. */
export function openMeter({ renderer, battle, lifetime, dimmed, metered = () => false }) {
  let ticket, size = 0, previous, started;
  // 그리기 차례가 시작한 때부터 그 장의 스크립트가 모두 끝난 때까지. 화면 주기에 묶인 기기에서도 구간의 무게가 갈린다.
  const after = new MessageChannel();
  after.port1.onmessage = () => { if (ticket !== undefined && previous !== undefined && size && size <= samples) works[size - 1] = performance.now() - previous; };
  lifetime.defer(() => after.port1.close());
  const { info } = renderer;
  // 건카메라는 `battle.picture` 안에서만 그린다. 거기서 그리기를 불렀으면 비춘 장이다. 주소에 debug 를 붙이지 않아도 안다.
  let filming = false, filmed = false;
  // 화면 그리기와 호위전차 계산에 든 시간. 그리기 안에서 다시 부르는 그리기는 한 번만 센다.
  let drawing = 0, drawn = 0, squadSpent = 0;
  const plainRender = renderer.render, { squad } = field, plainSquad = squad?.step;
  renderer.render = function (...args) {
    // 신의 지팡이의 흰 섬광은 장면에 없고 다 그린 화면 위에 따로 그린다(rods.js).
    if (dimmed() && args[0].material?.name === 'Rod flash') return;
    if (filming) filmed = true;
    const from = drawing++ ? 0 : performance.now();
    try { return plainRender.apply(this, args); } finally { if (!--drawing) drawn += performance.now() - from; }
  };
  if (squad) squad.step = function (dt) { const from = performance.now(); try { return plainSquad.call(this, dt); } finally { squadSpent += performance.now() - from; } };
  lifetime.defer(() => { renderer.render = plainRender; if (squad) squad.step = plainSquad; });
  // 그림자 맵을 그리는 동안 부른 수를 장마다 센다. three.js 는 서 있는 것의 그림자를 다시 그렸을 때만 그리기 안에서 `needsUpdate` 를 내린다.
  // 해가 흐를 때 한 칸씩 그린 장도 다시 그린 장으로 센다. 부서진 자리의 네모만 그린 장(battle/shadow-patch.js)은 나머지 장이다.
  const { shadowMap } = renderer, plainShade = shadowMap.render;
  let shading = 0, whole = false, shadeCalls = 0, shadeFaces = 0, due = shadowMap.needsUpdate;
  Object.defineProperty(shadowMap, 'needsUpdate', { configurable: true, enumerable: true, get: () => due, set(value) { if (due && !value && shading && !composing.patching) whole = true; due = value; } });
  shadowMap.render = function (...args) {
    if (shading) return plainShade.apply(this, args);
    const { calls: before, triangles: faces } = info.render;
    shading++;
    try { return plainShade.apply(this, args); } finally { shading--; shadeCalls += info.render.calls - before; shadeFaces += info.render.triangles - faces; }
  };
  lifetime.defer(() => { shadowMap.render = plainShade; Object.defineProperty(shadowMap, 'needsUpdate', { configurable: true, enumerable: true, writable: true, value: due }); });
  // 한 장에서 전투의 걸음이 시작한 때부터 마지막 그리기를 부른 때까지. 앞 장을 기다린 시간이 들지 않아 그래픽 칩에서 막힌 장과 계산에서 막힌 장이 갈린다.
  const { step: plainStep, picture: plainPicture } = battle;
  let busy = 0, stepped;
  battle.step = function (now) { stepped = performance.now(); return plainStep.call(this, now); };
  battle.picture = function () { filming = true; filmed = false; try { return plainPicture.call(this); } finally { filming = false; if (stepped !== undefined) busy += performance.now() - stepped; stepped = undefined; } };
  lifetime.defer(() => Object.assign(battle, { step: plainStep, picture: plainPicture }));
  function sample(now) {
    // 숨은 동안의 장은 게임이 그리지 않으므로 세지 않는다.
    if (document.hidden) previous = undefined;
    else if (previous !== undefined && size < samples) { gaps[size] = now - previous; draws[size] = drawn; squads[size] = squadSpent; busies[size] = busy; redrawn[size] = whole ? 1 : 0; shades[size] = shadeCalls; shadeTriangles[size] = shadeFaces; triangles[size] = info.render.triangles + aside.triangles; calls[size++] = info.render.calls + aside.calls; }
    if (!document.hidden) { previous = now; started ??= now; }
    drawn = squadSpent = busy = shadeCalls = shadeFaces = 0; whole = false;
    // 게임의 FPS 표시도 한 장마다 같은 수를 지우고 센다(frame-meter.js). 표시는 전투의 한 걸음 안에서 지우고 읽으므로 걸음의 앞뒤 어디서 지워도 서로의 수가 남는다. 건카메라의 몫은 `aside` 에 있다.
    info.reset();
    aside.calls = aside.triangles = 0;
    after.port2.postMessage(0);
    ticket = requestAnimationFrame(sample);
  }
  function startFrames() {
    stopFrames();
    size = 0; previous = started = undefined;
    info.autoReset = false;
    ticket = requestAnimationFrame(sample);
  }
  function stopFrames() {
    if (ticket !== undefined) cancelAnimationFrame(ticket);
    ticket = undefined;
    // 표시가 켜져 있으면 그쪽이 한 장을 모으고 있다.
    info.autoReset = !metered();
    return { gaps, size, calls, triangles, works, draws, squads, busies, redrawn, shades, shadeTriangles, started };
  }
  lifetime.defer(stopFrames);
  /** 지금 있는 셰이더 [번호, 재질 이름]. 로딩 뒤에 생긴 것을 이름으로 가린다. */
  const programs = () => (info.programs ?? []).map(({ id, name, type }) => [id, name || type]);
  const memory = () => ({
    geometries: info.memory.geometries, textures: info.memory.textures, programs: info.programs?.length ?? null,
    heapMiB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null,
  });

  return {
    startFrames, stopFrames, programs, memory,
    /** 화면을 숨긴 동안은 한 장으로 세지 않는다. */
    skipFrame() { previous = undefined; },
    /** 지금까지 잰 값. 배열은 계속 쓰므로 받은 쪽이 바로 읽는다. */
    get taken() { return { gaps, size, calls, triangles, works, draws, squads, busies }; },
    /** 마지막 장에 건카메라가 적을 비췄는지. */
    get gunCamera() { return filmed; },
    /** 지금 재고 있는지. */
    get running() { return ticket !== undefined; },
    /** 지금까지 잰 장의 수. 한 번 재는 동안 구간을 나누는 눈금이다. */
    get frames() { return size; },
  };
}
