import * as THREE from 'three';
import { mappedCamera } from './camera.js';
import { groundSampler } from '../mapped/spatial.js';
import { runFrames } from '../mapped/frame-loop.js';
import { makeMarkers } from './markers.js';
import { measureRendering } from '../render-measure.js';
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
    const street = view.get('measure') === '1' ? view.get('street') : null;

    let active, dirty = true, last = 0;
    const cameras = mappedCamera(renderer.domElement, data.manifest.bounds, {
      compact, reduced, ground, changed() { dirty = true; },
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

    const markers = makeMarkers(stage, data.places.landmarks, select);
    lifetime.defer(markers.dispose);
    const measure = view.get('measure') === '1' ? measureRendering(stage, renderer, reflection ? '평면 반사' : '하늘 반사') : null;
    if (measure) lifetime.defer(measure.destroy);
    const observer = new ResizeObserver(resize);
    lifetime.defer(() => observer.disconnect());
    observer.observe(stage);

    lifetime.defer(runFrames(now => {
      cameras.update();
      if (!dirty && (reduced || now - last < 30)) return;
      const camera = cameras.camera;
      const reflectionUpdated = world.update(now * .001, camera, reduced);
      measure?.before();
      renderer.render(world.scene, camera);
      markers.draw(camera, active);
      measure?.after();
      dirty = reflectionUpdated;
      last = now;
    }));
    return {
      focus(place) {
        active = place.id;
        const requested = Object.hasOwn(world.streetViews, street) && world.streetViews[street];
        const preset = requested || world.streetViews.corner;
        cameras.focus(place, place.id === 'terminal' ? preset : undefined);
      },
      reset: cameras.reset,
      zoom: cameras.zoom,
      detailView: cameras.detailView,
      light(dusk) {
        world.light(dusk);
        dirty = true;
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
