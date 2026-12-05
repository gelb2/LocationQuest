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
import { sceneLifetime } from '../webgl-resources.js';

function firstFrame(renderer, world, camera) {
  let shaderError;
  renderer.debug.onShaderError = (gl, program, vert, frag) => {
    shaderError = new Error('지도 3D 재질을 컴파일할 수 없습니다.', {
      cause: [gl.getProgramInfoLog(program), gl.getShaderInfoLog(vert), gl.getShaderInfoLog(frag)]
        .filter(Boolean).join('\n'),
    });
  };
  try {
    renderer.setRenderTarget(world.film.picture);
    world.compile(camera);
    world.film.render(world.scene, camera, 0);
    if (shaderError) throw shaderError;
  } finally {
    renderer.debug.onShaderError = null;
  }
}

export async function makeMappedWorld(stage, data, select, signal, time) {
  const compact = stage.clientWidth < 660;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const view = new URLSearchParams(location.search);
  const reflection = view.get('reflection') === 'plane' || (!compact && view.get('reflection') !== 'sky');
  const ground = groundSampler(data.elevation);
  const renderer = new THREE.WebGLRenderer({ antialias: !compact, powerPreference: 'high-performance' });
  const lifetime = sceneLifetime();
  lifetime.defer(() => {
    renderer.dispose();
    if (!renderer.getContext().isContextLost()) renderer.forceContextLoss();
    renderer.domElement.remove();
  });

  try {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, compact ? 1.25 : 1.65));
    renderer.toneMapping = THREE.CustomToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.domElement.setAttribute('aria-label', '3D 지형');
    const world = await buildScene(renderer, data, { compact, reflection, ground, lifetime, signal, time });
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
    const cameras = mappedCamera(renderer.domElement, data.manifest.bounds, {
      compact, reduced, ground, peak: data.elevation.heights.reduce((high, value) => Math.max(high, value), 0),
      roofAt: space.topAt,
      shot(place) {
        const { x, y, z } = place, away = ({ point }) => Math.hypot(point[0] - x, point[1] - z);
        const own = shots.find(({ point }) => Math.hypot(point[0] - x, point[1] - z) < 1), rank = item => away(item) - (own && item.name === own.name && item.number === own.number ? 100 : 0);
        const near = world.subjects.filter(item => away(item) < item.reach).sort((a, b) => rank(a) - rank(b));
        // A gate has two fronts.
        const shot = near.filter(item => item.point === near[0].point).map(item => nearShot(space, item, { narrow: compact, time })).filter(Boolean).sort((a, b) => b.score - a.score)[0];
        close = shot;
        return shot ?? { eye: frameShot(space, [x, y, z], { narrow: compact }), target: [x, y, z] };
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
    world.film.simplify(false);
    resize();
    firstFrame(renderer, world, cameras.camera);
    stage.append(renderer.domElement);

    const route = makeRouteLine(world.scene, data, world.roadAt);
    lifetime.defer(route.dispose);
    const beacon = makeBeacon(world.scene, world.roadAt);
    lifetime.defer(beacon.dispose);
    const markers = makeMarkers(stage, data.places.landmarks, select);
    lifetime.defer(markers.dispose);
    if (view.get('measure') === '1') {
      measure = measureRendering(stage, renderer, reflection ? '평면 반사' : '하늘 반사');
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
    const budget = frameBudget(sharp, ratio => {
      world.film.simplify(ratio < sharp);
      renderer.setPixelRatio(ratio);
      resize();
      dirty = true;
    });
    lifetime.defer(runFrames(now => {
      cameras.update(now);
      if (!dirty && (reduced || now - last < 30)) return;
      const camera = cameras.camera;
      const reflectionUpdated = world.update(now * .001, camera, reduced);
      route.follow(camera);
      const near = close && camera.isPerspectiveCamera;
      beacon.draw(near || still);
      beacon.tick(reduced ? 1.9 : now * .001);
      measure?.before();
      world.film.render(world.scene, camera, now * .001);
      markers.draw(camera, active, near);
      measure?.after();
      dirty = reflectionUpdated;
      if (last && !reduced) budget.frame(now - last);
      last = now;
    }));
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
