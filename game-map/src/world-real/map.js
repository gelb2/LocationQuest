// 정본: [렌더 객체와 장면의 책임](../../../design/GRAPHICS-RENDERING-CANON.md#렌더-객체와-장면의-책임) · [거리별로 그리는 것](../../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)
import * as THREE from 'three';
import { makeBeacon } from './beacon.js';
import { mappedCamera } from './camera.js';
import { groundSampler } from '../mapped/spatial.js';
import { dayTimes } from '../mapped/day-time.js';
import { shotsIn } from '../mapped/shots.js';
import { areaIndex } from '../mapped/area-index.js';
import { runFrames } from '../mapped/frame-loop.js';
import { makeMarkers } from './markers.js';
import { measureRendering } from '../render-measure.js';
import { regionLight } from '../lighting.js';
import { frameShot, lightShot, nearShot } from './director.js';
import { frameBudget } from './frame-budget.js';
import { makeRouteLine } from './route-line.js';
import { buildScene } from './scene.js';
import { closePlanWorker } from './plan-textures.js';
import { withRing } from '../mapped/load-scene.js';
import { sceneLifetime } from '../webgl-resources.js';

// Phones report three device pixels per CSS pixel. Two keep text and edges sharp at a cost the frame budget can still lower.
const startRatio = 2;
// Building the surroundings takes what the picture leaves of a 60 Hz frame (16.7 ms), short of a margin for the browser's own work.
// A late frame widens the margin; a run of frames on time narrows it, so each device finds what it can spare.
const growMargin = { start: 6, least: 3, most: 12, late: 20, wider: 1.5, narrower: .5, run: 60 };

async function firstFrame(renderer, world, camera) {
  let shaderError;
  renderer.debug.onShaderError = (gl, program, vert, frag) => {
    shaderError = new Error('지도 3D 재질을 컴파일할 수 없습니다.', {
      cause: [gl.getProgramInfoLog(program), gl.getShaderInfoLog(vert), gl.getShaderInfoLog(frag)]
        .filter(Boolean).join('\n'),
    });
  };
  try {
    renderer.setRenderTarget(world.film.picture);
    await world.compile(camera);
    world.beforePicture(camera);
    world.film.render(world.scene, camera, 0, camera.position);
    if (shaderError) throw shaderError;
  } finally {
    renderer.debug.onShaderError = null;
  }
}

export async function makeMappedWorld(stage, data, select, signal, time, ring) {
  // Width only shapes the framing. Every screen starts with the same detail; the frame budget lowers it by measurement.
  const narrow = stage.clientWidth < 660;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const view = new URLSearchParams(location.search);
  const reflection = view.get('reflection') !== 'sky';
  const ground = groundSampler(data.elevation);
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  const lifetime = sceneLifetime();
  lifetime.defer(() => {
    renderer.dispose();
    if (!renderer.getContext().isContextLost()) renderer.forceContextLoss();
    renderer.domElement.remove();
  });

  try {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, startRatio));
    renderer.toneMapping = THREE.CustomToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.domElement.setAttribute('aria-label', '3D 지형');
    const world = await buildScene(renderer, data, { reflection, ground, lifetime, signal, time });
    signal?.throwIfAborted();
    const measured = name => view.get('measure') === '1' ? view.get(name) : null;
    const still = view.get('still') === '1', street = measured('street'), given = measured('eye')?.split(',').map(Number);

    let active, dirty = true, last = 0, close, measure;
    let captionPlace = '전체', captionCamera = '전체', captionLight = '낮';
    const labelSample = () => measure?.setView([captionPlace, captionCamera, captionLight].join(' · '));
    const buildingAt = areaIndex(data.structures.buildings);
    const space = {
      ground, surface: world.roadAt, wet: world.wet, leafAt: world.leafAt, posts: world.posts, walls: world.walls,
      topAt(x, z) {
        const building = buildingAt(x, z);
        return building ? world.tops.get(building.id) ?? building.baseY + building.heightM : -Infinity;
      },
    };
    const shots = shotsIn(data.manifest);
    // The camera stays over the region. Around it the map is drawn as far as the fog lets anything be seen.
    const cameras = mappedCamera(renderer.domElement, data.manifest.focus ?? data.manifest.bounds, {
      narrow, reduced, ground, peak: data.elevation.heights.reduce((high, value) => Math.max(high, value), 0),
      roofAt: space.topAt,
      shot(place) {
        const { x, y, z } = place, away = ({ point }) => Math.hypot(point[0] - x, point[1] - z);
        const own = shots.find(({ point }) => Math.hypot(point[0] - x, point[1] - z) < 1), rank = item => away(item) - (own && item.name === own.name && item.number === own.number ? 100 : 0);
        const near = world.subjects.filter(item => away(item) < item.reach).sort((a, b) => rank(a) - rank(b));
        // A gate has two fronts.
        const shot = near.filter(item => item.point === near[0].point).map(item => nearShot(space, item, { narrow, time })).filter(Boolean).sort((a, b) => b.score - a.score)[0];
        close = shot;
        return shot ?? { eye: frameShot(space, [x, y, z], { narrow }), target: [x, y, z] };
      },
      changed() { dirty = true; measure?.reset(); },
    });
    lifetime.defer(cameras.dispose);
    function resize() {
      const width = Math.max(1, stage.clientWidth), height = Math.max(1, stage.clientHeight);
      cameras.resize(width, height);
      renderer.setSize(width, height, false);
      world.film.resize();
    }
    cameras.reset();
    resize();
    await firstFrame(renderer, world, cameras.camera);
    signal?.throwIfAborted();
    stage.append(renderer.domElement);

    const route = makeRouteLine(world.scene, data, world.roadAt);
    lifetime.defer(route.dispose);
    const beacon = makeBeacon(world.scene, world.roadAt);
    lifetime.defer(beacon.dispose);
    const markers = makeMarkers(stage, data.places.landmarks, select);
    lifetime.defer(markers.dispose);
    // The surroundings are built in what is left of each frame, and not while the eye comes down to a place.
    let closed = false, growing = true;
    lifetime.defer(() => { closed = true; });
    ring?.then(found => {
      if (!found) closePlanWorker();
      if (!found || closed) return;
      world.addRing(found, withRing(data, found));
      growing = true;
    });
    if (view.get('measure') === '1') {
      measure = measureRendering(stage, renderer, reflection ? '평면 반사' : '하늘 반사');
      // Measuring tools read the triangles of each mesh and where the camera is from here.
      window.__scene = world.scene;
      window.__view = () => ({ position: cameras.camera.position.toArray(), target: cameras.target.toArray(), zoom: cameras.camera.zoom });
      labelSample();
      lifetime.defer(measure.destroy);
    }
    // Any touch or key ends the flight at its goal.
    const land = () => cameras.land();
    for (const kind of ['pointerdown', 'wheel', 'keydown']) {
      addEventListener(kind, land, { capture: true, passive: true });
      lifetime.defer(() => removeEventListener(kind, land, { capture: true }));
    }
    const observer = new ResizeObserver(resize);
    lifetime.defer(() => observer.disconnect());
    observer.observe(stage);

    const sharp = renderer.getPixelRatio();
    // Pixels go first, then the passes in the order of the rendering canon.
    const budget = frameBudget(sharp, {
      resize(ratio) {
        renderer.setPixelRatio(ratio);
        resize();
        dirty = true;
      },
      steps: ['reflection', 'mirror', 'air', 'samples', 'shadow'].map(step => () => { world.lower(step); resize(); dirty = true; }),
    });
    let margin = growMargin.start, onTime = 0, previous, waited = 0;
    lifetime.defer(runFrames(now => {
      const began = performance.now(), gap = previous === undefined ? 0 : now - previous;
      previous = now;
      cameras.update(now);
      // Water, cars and people move, so every frame is drawn unless motion is reduced.
      if (dirty || !reduced) draw(now);
      if (growing && !cameras.flying) {
        if (gap > growMargin.late) [margin, onTime] = [Math.min(growMargin.most, margin + growMargin.wider), 0];
        else if (++onTime >= growMargin.run) [margin, onTime] = [Math.max(growMargin.least, margin - growMargin.narrower), 0];
        // A device that never has time to spare still builds a step every half second.
        const until = began + 16.7 - margin, spare = performance.now() < until;
        waited = spare ? 0 : waited + 1;
        growing = world.grow(until, waited >= growMargin.run / 2);
        if (waited >= growMargin.run / 2) waited = 0;
        dirty = true;
      }
    }));
    function draw(now) {
      const camera = cameras.camera;
      const reflectionUpdated = world.update(now * .001, camera, reduced, cameras.target);
      route.follow(camera);
      const near = close && camera.isPerspectiveCamera;
      beacon.draw(near || still);
      beacon.tick(reduced ? 1.9 : now * .001);
      measure?.before();
      world.beforePicture(camera);
      world.film.render(world.scene, camera, now * .001, cameras.target);
      markers.draw(camera, active, near);
      measure?.after(now);
      dirty = reflectionUpdated;
      if (last && !reduced) budget.frame(now - last);
      last = now;
    }
    function relight() {
      const { camera, target } = cameras;
      world.keepClear(close && camera.isPerspectiveCamera ? camera.position : undefined, target);
      const profile = camera.isPerspectiveCamera ? lightShot(space, time, camera.position.toArray(), target.toArray(), close?.sun) : regionLight(time, { above: true });
      world.light(time, profile, ground(target.x, target.z));
    }
    return {
      focus(place) {
        active = place.id;
        close = undefined;
        if (place.live) beacon.hide();
        else beacon.show(place.point);
        captionPlace = place.title;
        captionCamera = '전체';
        const requested = Object.hasOwn(world.streetViews, street) && world.streetViews[street];
        const preset = requested || world.streetViews.corner;
        const above = ([x, y, z]) => [x, ground(x, z) + y, z];
        cameras.focus(place, given ? { eye: above(given.slice(0, 3)), target: above(given.slice(3)) } : place.id === 'terminal' ? preset : undefined);
        relight();
        labelSample();
      },
      reset() {
        captionPlace = '전체';
        captionCamera = '전체';
        cameras.reset();
        relight();
        labelSample();
      },
      zoom: cameras.zoom,
      refresh() { dirty = true; },
      route(points) {
        route.show(points);
        dirty = true;
      },
      detailView() {
        captionCamera = '근접';
        cameras.detailView();
        relight();
        if (!still) cameras.arrive();
        labelSample();
      },
      light(next) {
        time = next;
        relight();
        dirty = true;
        captionLight = dayTimes[time];
        labelSample();
      },
      destroy: lifetime.close,
    };
  } catch (error) {
    try {
      lifetime.close();
    } catch (cleanupError) {
      throw new AggregateError([error, cleanupError], '3D 지도를 열 수 없습니다.');
    }
    throw error;
  }
}
