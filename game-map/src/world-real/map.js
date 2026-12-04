import * as THREE from 'three';
import { mappedCamera } from './camera.js';
import { groundSampler } from '../mapped/spatial.js';
import { containsPoint } from '../mapped/polygon-coverage.js';
import { runFrames } from '../mapped/frame-loop.js';
import { makeMarkers } from './markers.js';
import { measureRendering } from '../render-measure.js';
import { frameBudget } from './frame-budget.js';
import { makeRouteLine } from './route-line.js';
import { buildScene } from './scene.js';
import { sceneLifetime } from '../webgl-resources.js';

function firstFrame(renderer, world, camera) {
  let shaderError;
  renderer.debug.onShaderError = (gl, program, vert, frag) => {
    shaderError = new Error('경안천 3D 재질을 컴파일할 수 없습니다.', {
      cause: [gl.getProgramInfoLog(program), gl.getShaderInfoLog(vert), gl.getShaderInfoLog(frag)]
        .filter(Boolean).join('\n'),
    });
  };
  try {
    world.compile(camera);
    renderer.render(world.scene, camera);
    if (shaderError) throw shaderError;
  } finally {
    renderer.debug.onShaderError = null;
  }
}

export async function makeMappedWorld(stage, data, select, signal) {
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
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.domElement.setAttribute('aria-label', '경안천 3D 지형');
    const world = await buildScene(renderer, data, { compact, reflection, ground, lifetime, signal });
    signal?.throwIfAborted();
    const measured = name => view.get('measure') === '1' ? view.get(name) : null;
    const street = measured('street'), given = measured('eye')?.split(',').map(Number);

    let active, dirty = true, last = 0, measure;
    let captionPlace = '경안천 전체', captionCamera = '전체', captionLight = '낮';
    const labelSample = () => measure?.setView([captionPlace, captionCamera, captionLight].join(' · '));
    const footprints = data.structures.buildings.map(item => {
      const xs = item.ring.map(point => point[0]), zs = item.ring.map(point => point[1]);
      return { item, box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] };
    });
    const cameras = mappedCamera(renderer.domElement, data.manifest.bounds, {
      compact, reduced, ground,
      roofAt(x, z) {
        const building = footprints.find(({ box, item }) => x > box[0] && x < box[2] && z > box[1] && z < box[3] && containsPoint(item, [x, z]))?.item;
        return building ? world.tops.get(building.id) ?? building.baseY + building.heightM : -Infinity;
      },
      changed() { dirty = true; measure?.reset(); },
    });
    lifetime.defer(cameras.dispose);
    function resize() {
      const width = Math.max(1, stage.clientWidth), height = Math.max(1, stage.clientHeight);
      cameras.resize(width, height);
      renderer.setSize(width, height, false);
    }
    cameras.reset();
    resize();
    firstFrame(renderer, world, cameras.camera);
    stage.append(renderer.domElement);

    const route = makeRouteLine(world.scene, data, world.roadAt);
    lifetime.defer(route.dispose);
    const markers = makeMarkers(stage, data.places.landmarks, select);
    lifetime.defer(markers.dispose);
    if (view.get('measure') === '1') {
      measure = measureRendering(stage, renderer, reflection ? '평면 반사' : '하늘 반사');
      labelSample();
      lifetime.defer(measure.destroy);
    }
    const observer = new ResizeObserver(resize);
    lifetime.defer(() => observer.disconnect());
    observer.observe(stage);

    const budget = frameBudget(renderer.getPixelRatio(), ratio => {
      renderer.setPixelRatio(ratio);
      resize();
      dirty = true;
    });
    lifetime.defer(runFrames(now => {
      cameras.update();
      if (!dirty && (reduced || now - last < 30)) return;
      const camera = cameras.camera;
      const reflectionUpdated = world.update(now * .001, camera, reduced);
      route.follow(camera);
      measure?.before();
      renderer.render(world.scene, camera);
      markers.draw(camera, active);
      measure?.after();
      dirty = reflectionUpdated;
      if (last && !reduced) budget.frame(now - last);
      last = now;
    }));
    return {
      focus(place) {
        active = place.id;
        captionPlace = place.title;
        captionCamera = '전체';
        const requested = Object.hasOwn(world.streetViews, street) && world.streetViews[street];
        const preset = requested || world.streetViews.corner;
        const above = ([x, y, z]) => [x, ground(x, z) + y, z];
        cameras.focus(place, given ? { eye: above(given.slice(0, 3)), target: above(given.slice(3)) } : place.id === 'terminal' ? preset : undefined);
        labelSample();
      },
      reset() {
        captionPlace = '경안천 전체';
        captionCamera = '전체';
        cameras.reset();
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
        labelSample();
      },
      light(dusk) {
        world.light(dusk);
        dirty = true;
        captionLight = dusk ? '저녁' : '낮';
        labelSample();
      },
      destroy: lifetime.close,
    };
  } catch (error) {
    try {
      lifetime.close();
    } catch (cleanupError) {
      throw new AggregateError([error, cleanupError], '경안천 3D 지도를 열 수 없습니다.');
    }
    throw error;
  }
}
