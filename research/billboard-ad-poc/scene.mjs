import * as THREE from 'three';
import { CSS3DObject, CSS3DRenderer } from '/CSS3DRenderer.js';
import { normalize } from './adapters.mjs';
import { measureView, viewGate } from './viewability.mjs';

const { mediaOrigin } = await fetch('/config').then(response => response.json());
const stage = document.querySelector('#stage');
const status = document.querySelector('output');
const scene = new THREE.Scene();
scene.background = new THREE.Color('#30485b');
const camera = new THREE.PerspectiveCamera(41, innerWidth / innerHeight, 0.1, 100);
camera.position.z = 12;
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(devicePixelRatio);
stage.append(renderer.domElement);

const gl = renderer.getContext();
const gpu = gl.getExtension('WEBGL_debug_renderer_info');
const adGeometry = new THREE.PlaneGeometry(2.8, 1.4);
const wideGeometry = new THREE.PlaneGeometry(2.8, 0.7);
const building = new THREE.Mesh(new THREE.BoxGeometry(3.15, 1.67, 0.6), new THREE.MeshBasicMaterial({ color: '#96a9b6' }));
building.position.z = 1;
scene.add(building);
const cssScene = new THREE.Scene();
const css = new CSS3DRenderer();
css.setSize(innerWidth, innerHeight);
css.domElement.className = 'css-scene';
stage.append(css.domElement);

const fallback = labelTexture();
const board = new THREE.Mesh(adGeometry, new THREE.MeshBasicMaterial({ map: fallback }));
scene.add(board);
const visibilityEvents = [];
let active;
let overlay;
let video;
let playingTest = false;

function labelTexture(label = '기본 소재', image) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = image ? '#0f2738' : '#29624e';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (image) {
    const width = 512;
    const height = 198;
    const scale = Math.min(width / image.naturalWidth, height / image.naturalHeight);
    const [w, h] = [image.naturalWidth * scale, image.naturalHeight * scale];
    ctx.drawImage(image, (width - w) / 2, (height - h) / 2, w, h);
  }
  ctx.font = 'bold 24px system-ui';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.fillText(label, 256, image ? 237 : 132, 480);
  return colorTexture(new THREE.CanvasTexture(canvas));
}

function colorTexture(texture) {
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  return texture;
}

function imageAt(url, cors = true) {
  const image = new Image();
  if (cors) image.crossOrigin = 'anonymous';
  image.src = url;
  return image.decode().then(() => image);
}

function attach(texture) {
  if (board.material.map !== fallback && board.material.map !== texture) board.material.map.dispose();
  board.material.map = texture;
  board.material.needsUpdate = true;
}

function layout({ angle = 0, scale = 1, x = 0, blocked = false } = {}) {
  board.rotation.y = THREE.MathUtils.degToRad(angle);
  board.scale.setScalar(scale);
  board.position.x = x;
  building.visible = blocked;
  building.position.x = blocked === 'partial' ? 1.6 : 0;
}

function draw() {
  renderer.render(scene, camera);
  if (overlay) css.render(cssScene, camera);
}

function pixel(x = innerWidth / 2, y = innerHeight / 2) {
  const rgba = new Uint8Array(4);
  gl.readPixels(Math.floor(x * devicePixelRatio), Math.floor((innerHeight - y) * devicePixelRatio),
    1, 1, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
  return [...rgba];
}

function uploadProbe(source) {
  const result = { uploads: 0, errors: [] };
  const names = ['texImage2D', 'texSubImage2D'];
  const originals = names.map(name => gl[name]);
  names.forEach((name, i) => {
    gl[name] = function (...args) {
      if (!args.includes(source)) return originals[i].apply(this, args);
      try {
        const upload = originals[i].apply(this, args);
        result.uploads++;
        const error = gl.getError();
        if (error !== gl.NO_ERROR) result.errors.push(`WebGL 오류 0x${error.toString(16)}`);
        return upload;
      } catch (error) {
        result.errors.push(String(error));
        throw error;
      }
    };
  });
  return { result, close: () => names.forEach((name, i) => { gl[name] = originals[i]; }) };
}

async function trackUrls(group, phase, urls, details = {}) {
  await Promise.all(urls.map(async (url, index) => {
    const target = new URL(url, location.href);
    const qs = new URLSearchParams({
      group, phase, index, target: target.origin === location.origin ? target.pathname + target.search : target.hostname,
      pageMs: performance.now().toFixed(2), ...details,
    });
    const response = await fetch('/track?' + qs);
    if (!response.ok) throw new Error(`로컬 기록기 HTTP ${response.status}`);
  }));
}

function setVisibilityListener() {
  document.addEventListener('visibilitychange', event => {
    const observation = {
      hidden: document.hidden, trusted: event.isTrusted, pageMs: performance.now(),
      beforeResetMs: active?.state.continuousMs ?? 0,
    };
    if (document.hidden && active) {
      active.gate.reset();
      active.state.continuousMs = 0;
    }
    observation.afterResetMs = active?.state.continuousMs ?? 0;
    visibilityEvents.push(observation);
    sessionStorage.setItem('billboard-visibility', JSON.stringify(visibilityEvents));
  });
}

setVisibilityListener();

function startView(group, creative) {
  const reports = [];
  const pending = [];
  const gate = viewGate(creative.kind, observation => {
    reports.push({ ...observation, pageMs: performance.now() });
    const targets = creative.viewableUrls.length ? creative.viewableUrls : ['/local/viewable'];
    pending.push(trackUrls(group, 'viewable', targets, {
      continuousMs: observation.continuousMs.toFixed(2),
    }).catch(error => { reports.at(-1).error = String(error); }));
  });
  active = { gate, reports, pending, state: { continuousMs: 0, sent: false }, latest: null };
}

function tick(now) {
  if (!document.hidden && !playingTest && active) {
    const measurement = measure();
    active.latest = measurement;
    const playing = !video || (!video.paused && !video.ended && !video.seeking
      && video.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA);
    active.state = active.gate.update(video ? video.currentTime * 1000 : now, measurement, playing);
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

function measure() {
  draw();
  return measureView(board, camera, building.visible ? [building] : []);
}

function resetScene() {
  active = null;
  if (video) {
    video.pause();
    video.removeAttribute('src');
    video.load();
    video = null;
  }
  if (overlay) {
    overlay.removeFromParent();
    overlay.element.remove();
    overlay = null;
  }
  board.geometry = adGeometry;
  board.visible = true;
  layout();
  attach(fallback);
  draw();
}

const openImage = mediaOrigin + '/creative-open.svg';
const closedImage = mediaOrigin + '/creative-closed.svg';

async function imageTrial(blocked) {
  resetScene();
  board.geometry = wideGeometry;
  const baseline = [pixel(130, 420), pixel(245, 418)];
  const creative = normalize('image', { src: blocked ? closedImage : openImage });
  try {
    const image = await imageAt(creative.src);
    const probe = uploadProbe(image);
    try {
      attach(colorTexture(new THREE.Texture(image)));
      board.material.map.needsUpdate = true;
      draw();
    } finally {
      probe.close();
    }
    if (!probe.result.uploads || probe.result.errors.length) throw new Error(probe.result.errors.join(' / ') || '텍스처 업로드 0회');
    return { outcome: 'texture', upload: probe.result, size: [image.naturalWidth, image.naturalHeight],
      pixels: [pixel(130, 420), pixel(245, 418)], baseline };
  } catch (error) {
    const raw = await imageAt(creative.src, false);
    const isolated = document.createElement('canvas').getContext('webgl2');
    let webglError;
    try {
      isolated.bindTexture(isolated.TEXTURE_2D, isolated.createTexture());
      isolated.texImage2D(isolated.TEXTURE_2D, 0, isolated.RGBA, isolated.RGBA, isolated.UNSIGNED_BYTE, raw);
    } catch (exception) {
      webglError = String(exception);
    }
    attach(fallback);
    draw();
    return { outcome: 'fallback', error: String(error), webglError, baseline, pixels: [pixel(130, 420), pixel(245, 418)] };
  }
}

async function nativeTrial(group = 'native') {
  resetScene();
  // OpenRTB Native 1.2 §6.1. 시험 이미지·링크를 바꾸고 구형 및 이미지 추적 주소를 더했다.
  const creative = normalize('native', JSON.stringify({
    native: {
      ver: '1.2', link: { url: location.origin + '/hidden-probe' },
      assets: [
        { id: 123, required: 1, title: { text: 'Learn about this awesome thing' } },
        { id: 124, required: 1, img: { url: openImage } },
        { id: 128, required: 1, img: { url: openImage } },
        { id: 126, required: 1, data: { value: 'My Brand' } },
        { id: 127, required: 1, data: { value: 'Learn all about this awesome story of someone using my product.' } },
      ],
      imptrackers: ['/pixel/legacy-imp'],
      eventtrackers: [
        { event: 1, method: 2, url: '/pixel/script-imp' },
        { event: 1, method: 1, url: '/pixel/event-imp' },
        { event: 2, method: 1, url: '/pixel/event-viewable' },
      ],
      privacy: location.origin + '/hidden-probe',
    },
  }));
  const base = pixel(245, 419);
  const texture = labelTexture(creative.title, await imageAt(creative.src));
  const probe = uploadProbe(texture.image);
  attach(texture);
  try { draw(); } finally { probe.close(); }
  const renderedAtMs = performance.now();
  await trackUrls(group, 'impression', creative.impressionUrls, { renderedAtMs });
  startView(group, creative);
  return { creative, base, drawn: pixel(245, 419), renderedAtMs, upload: probe.result };
}

function waitForVideoFrame(element, signal) {
  return new Promise((resolve, reject) => {
    const finish = error => {
      clearTimeout(timer);
      element.cancelVideoFrameCallback(callback);
      element.removeEventListener('error', failed);
      signal.removeEventListener('abort', canceled);
      if (error) reject(error);
      else resolve();
    };
    const failed = () => finish(new Error(`MediaError ${element.error?.code}: ${element.error?.message}`));
    const canceled = () => finish(signal.reason);
    const timer = setTimeout(() => finish(new Error('동영상 첫 프레임 대기 15초 초과')), 15000);
    const callback = element.requestVideoFrameCallback(() => finish());
    element.addEventListener('error', failed, { once: true });
    signal.addEventListener('abort', canceled, { once: true });
  });
}

function nextFrame() {
  return new Promise(resolve => requestAnimationFrame(resolve));
}

async function vastTrial(source = 'google') {
  resetScene();
  let phase = 'tag';
  let creative;
  let host;
  let probe;
  const attempt = new AbortController();
  try {
    const response = await fetch('/vast?source=' + source);
    if (!response.ok) throw new Error(`VAST HTTP ${response.status}: ${await response.text()}`);
    creative = normalize('vast', await response.text());
    host = new URL(creative.src).hostname;
    phase = 'video';
    video = document.createElement('video');
    video.crossOrigin = 'anonymous';
    video.muted = true;
    video.playsInline = true;
    video.src = creative.src;
    // 화면 밖 요소를 붙여 첫 프레임 콜백과 실제 비디오 재생을 기다린다.
    video.style.cssText = 'position:fixed;left:-2000px;width:1px;height:1px';
    document.body.append(video);
    const first = waitForVideoFrame(video, attempt.signal);
    await Promise.all([first, video.play()]);
    const element = video;
    probe = uploadProbe(element);
    const texture = colorTexture(new THREE.VideoTexture(element));
    texture.needsUpdate = true;
    attach(texture);
    draw();
    if (probe.result.uploads === 0 || probe.result.errors.length) {
      throw new Error(probe.result.errors.join(' / ') || 'VideoTexture 업로드 0회');
    }

    const size = [element.videoWidth, element.videoHeight];
    const duration = element.duration;
    const samples = [[element.currentTime, pixel()]];
    const pending = [];
    const timings = {};
    const emit = (event, list) => {
      timings[event] = element.currentTime;
      pending.push(trackUrls(`vast-${source}`, event, list, {
        mediaTime: element.currentTime.toFixed(3), duration: duration.toFixed(3),
      }).then(() => null, error => String(error)));
    };
    emit('impression', creative.impressionUrls);
    emit('start', creative.playback.start);
    startView(`vast-${source}`, creative);
    const gate = active.gate;
    for (const state of ['waiting', 'seeking', 'pause']) {
      element.addEventListener(state, gate.reset, { signal: attempt.signal });
    }
    let firstQuartile = false;
    const deadline = performance.now() + duration * 1000 + 10000;
    while (!element.ended && performance.now() < deadline) {
      if (element.error) throw new Error(`MediaError ${element.error.code}: ${element.error.message}`);
      if (!firstQuartile && element.currentTime >= duration / 4) {
        emit('firstQuartile', creative.playback.firstQuartile);
        firstQuartile = true;
      }
      if (samples.length === 1 && element.currentTime >= duration / 2) {
        draw();
        samples.push([element.currentTime, pixel()]);
      }
      await nextFrame();
    }
    if (!element.ended) throw new Error('동영상 완료 대기 시간 초과');
    emit('complete', creative.playback.complete);
    const trackingErrors = (await Promise.all(pending)).filter(Boolean);
    await Promise.all(active.pending);
    return { source, host, outcome: 'played', version: creative.vastVersion, size, duration, timings, samples,
      upload: probe.result, trackingErrors, view: active.reports, trackingCounts: Object.fromEntries(
        Object.entries(creative.playback).map(([event, list]) => [event, list.length])),
    };
  } catch (error) {
    attach(fallback);
    draw();
    return { source, host, phase, outcome: 'fallback', error: String(error), mediaError: video?.error?.message };
  } finally {
    attempt.abort();
    probe?.close();
    video?.remove();
  }
}

async function iframeTrial() {
  resetScene();
  layout({ blocked: true });
  const frame = document.createElement('iframe');
  frame.title = '교차 출처 광고';
  frame.style.cssText = 'width:280px;height:140px;border:0';
  frame.src = mediaOrigin + '/display';
  const loaded = new Promise(resolve => frame.addEventListener('load', resolve, { once: true }));
  overlay = new CSS3DObject(frame);
  overlay.scale.setScalar(0.01);
  overlay.position.z = 0.05;
  cssScene.add(overlay);
  draw();
  await loaded;
  const errors = {};
  const context = document.createElement('canvas').getContext('2d');
  const separateGl = document.createElement('canvas').getContext('webgl2');
  separateGl.bindTexture(separateGl.TEXTURE_2D, separateGl.createTexture());
  const actions = {
    document: () => frame.contentWindow.document.body,
    canvas: () => context.drawImage(frame, 0, 0),
    webgl: () => separateGl.texImage2D(separateGl.TEXTURE_2D, 0, separateGl.RGBA,
      separateGl.RGBA, separateGl.UNSIGNED_BYTE, frame),
  };
  for (const [name, action] of Object.entries(actions)) {
    try { action(); } catch (error) { errors[name] = String(error); }
  }
  return { errors, iframeZ: overlay.position.z, buildingZ: building.position.z,
    buildingPixel: pixel(), visibility: measure() };
}

function overlayVisible(visible) {
  css.domElement.style.visibility = visible ? 'visible' : 'hidden';
}

function stats() {
  return {
    three: THREE.REVISION, webgl: gl.getParameter(gl.VERSION),
    renderer: gpu ? gl.getParameter(gpu.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    viewport: [innerWidth, innerHeight], buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight], dpr: devicePixelRatio,
  };
}

async function benchmark(count, warmup = 45, frames = 180) {
  resetScene();
  playingTest = true;
  board.visible = false;
  building.visible = true;
  building.position.set(-0.82, 0, 1);
  const boards = [];
  for (let i = 0; i < count; i++) {
    const texture = labelTexture(`광고판 ${i + 1}`);
    const mesh = new THREE.Mesh(i % 2 === 0 ? adGeometry : wideGeometry, new THREE.MeshBasicMaterial({ map: texture }));
    mesh.scale.setScalar(0.38);
    mesh.position.set(i % 2 ? 0.91 : -0.91, Math.floor(i / 2) * 0.76 - 1.52, 2);
    scene.add(mesh);
    boards.push(mesh);
  }
  const intervals = [];
  const cpu = [];
  try {
    let last = await nextFrame();
    for (let i = 0; i < warmup + frames; i++) {
      const now = await nextFrame();
      camera.position.x = Math.sin(i * 0.024) * 0.18;
      camera.lookAt(0, 0, 0);
      const begin = performance.now();
      draw();
      if (i >= warmup) {
        cpu.push(performance.now() - begin);
        intervals.push(now - last);
      }
      last = now;
    }
    const p95 = values => values.sort((a, b) => a - b)[Math.ceil(values.length * 0.95) - 1];
    return {
      count, warmup, frames, frameP95Ms: p95(intervals), cpuRenderP95Ms: p95(cpu),
      drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
      rendererTextureCount: renderer.info.memory.textures,
      adTextureBytes: boards.reduce((bytes, mesh) => {
        const { width, height } = mesh.material.map.image;
        return bytes + width * height * 4;
      }, 0),
    };
  } finally {
    for (const mesh of boards) {
      mesh.removeFromParent();
      mesh.material.map.dispose();
      mesh.material.dispose();
    }
    camera.position.x = 0;
    camera.lookAt(0, 0, 0);
    building.position.set(0, 0, 1);
    playingTest = false;
    resetScene();
  }
}

window.billboard = {
  imageTrial, nativeTrial, vastTrial, iframeTrial, overlayVisible, layout, measure, stats, benchmark, resetScene,
  viewState: () => ({ ...active?.state, latest: active?.latest, reports: active?.reports, visibilityEvents,
    hidden: document.hidden }),
  async flush() { await Promise.all(active?.pending ?? []); },
};

const actions = {
  image: () => imageTrial(false), fallback: () => imageTrial(true), native: () => nativeTrial(),
  vast: () => vastTrial(), iframe: () => iframeTrial(),
};
document.querySelector('nav').addEventListener('click', async event => {
  const button = event.target.closest('button');
  if (!button) return;
  const buttons = [...document.querySelectorAll('button')];
  buttons.forEach(item => { item.disabled = true; });
  status.value = '실행 중';
  try {
    const result = await actions[button.dataset.case]();
    status.value = { texture: '이미지 표시', fallback: '기본 소재 표시', played: '동영상 재생 완료' }[result.outcome] ??
      (button.dataset.case === 'native' ? '네이티브 소재 표시' : '건물 앞에 겹친 iframe 표시');
    console.log(result);
  } catch (error) {
    status.value = String(error);
  } finally {
    buttons.forEach(item => { item.disabled = false; });
  }
});

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  css.setSize(innerWidth, innerHeight);
  draw();
});
resetScene();
status.value = '시험을 선택하세요';
