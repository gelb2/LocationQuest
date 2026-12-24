// 정본: [표적과 건카메라](../../../design/BATTLE-CANON.md#표적과-건카메라)
import { restoreCounts } from '../../../game-mode/src/ui/frame-meter.js';
import * as T from 'three';
import { field } from '../../../game-mode/src/field/hook.js';
import { late } from '../../../game-mode/src/late.js';
import { projectiles } from '../../../game-mode/src/effects/spawn.js';
import { freeFallBombs, bombParts } from '../../../game-mode/src/enemies/jets.js';
import { FCS_SPECS } from '../../../game-mode/src/enemies/assets.js';
import { weaponModules } from '../../../game-mode/src/tank/modules.js';
import { projectileShape } from '../../../game-mode/src/weapons/guns.js';
import { gunDirector, gunPriority, gunTags } from './gun-director.js';
import { gunSignal, signalSize } from './gun-signal.js';
import { unitLayer } from './host.js';
import { projectSubject, subjectBounds } from './subject.js';
import { gunDetail } from './units.js';
import { sightPool } from './sight-pool.js';
import { unitWarm } from './unit-warm.js';
import { boxOf, screenHeight, screenWidth } from '../../../game-mode/src/landscape.js';

function panel(renderer) {
  const canvas = renderer.domElement, size = new T.Vector2(), pictured = new T.Vector4();
  let across = 0, up = 0;
  let anchor = document.getElementById('battle-cam'), own = !anchor;
  if (own) {
    anchor = document.createElement('div');
    anchor.id = 'battle-cam';
    anchor.setAttribute('aria-hidden', 'true');
    anchor.style.cssText = 'position:fixed;right:24px;top:204px;width:168px;height:168px;pointer-events:none';
    document.body.append(anchor);
  }
  const phone = matchMedia('(pointer:coarse) and (max-width:767px)');
  const viewport = new T.Vector4();
  function place() {
    if (own) {
      const size = phone.matches ? '84px' : '168px';
      if (anchor.style.width !== size) anchor.style.width = anchor.style.height = size;
    }
    const { left, top, width, height } = boxOf(anchor);
    const stage = boxOf(canvas), side = Math.min(width, height);
    across = stage.width; up = stage.height;
    viewport.set(left - stage.left, stage.bottom - top - side, side, side);
  }
  const observer = new ResizeObserver(place);
  observer.observe(anchor); observer.observe(canvas);
  // FPS 표시를 켜면 크기는 그대로 자리만 내려간다. 세로줄의 높이가 바뀔 때 다시 잰다.
  if (anchor.parentElement) observer.observe(anchor.parentElement);
  window.addEventListener('resize', place);
  phone.addEventListener('change', place);
  return {
    viewport,
    /** 화면의 자리를 그림의 자리로 바꾼다. 그림은 화면에 놓인 크기보다 클 수 있다(pictureOf). */
    onPicture() {
      renderer.getSize(size);
      const x = size.x / across, y = size.y / up;
      return pictured.set(viewport.x * x, viewport.y * y, viewport.z * x, viewport.w * y);
    },
    dispose() {
      observer.disconnect();
      window.removeEventListener('resize', place);
      phone.removeEventListener('change', place);
      if (own) anchor.remove();
    },
  };
}

const turretSources = ['agl', 'hmg', 'cram', 'kashtan'];

export function openGunCamera(renderer, mainCamera, flame, sprite, debug, apart = false) {
  const display = panel(renderer), director = gunDirector(), project = projectSubject();
  const groundFire = { agl: { target: null, until: 0, fresh: false }, hmg: { target: null, until: 0, fresh: false } };
  field.gunShot = (source, target) => {
    const report = groundFire[source];
    if (report) {
      report.target = target;
      report.until = field.clock + FCS_SPECS[source].cd + .05;
      report.fresh = true;
    }
  };
  const tracking = Object.fromEntries(Object.keys(gunTags).map(source => [source, { target: null, rank: 0 }]));

  const scene = new T.Scene(), camera = new T.PerspectiveCamera(36, 1, .2, 420);
  camera.layers.enable(unitLayer);
  scene.background = new T.Color().setRGB(.46, .53, .57);
  scene.fog = new T.Fog(scene.background, 95, 380);
  const ground = new T.Mesh(new T.PlaneGeometry(850, 850), new T.MeshBasicMaterial({
    color: new T.Color().setRGB(.34, .40, .34),
  }));
  ground.rotation.x = -Math.PI / 2;
  const sun = new T.DirectionalLight(0xfff4df, 2.35);
  sun.position.set(2, 5, 3);
  const borrow = new T.Group();
  scene.add(ground, sun, new T.HemisphereLight(0xe4f4ff, 0x89917d, 2.9), borrow);
  const picture = new T.WebGLRenderTarget(signalSize, signalSize, { depthTexture: new T.DepthTexture(signalSize, signalSize) });
  const signal = new T.WebGLRenderTarget(signalSize, signalSize, { depthBuffer: false });
  const crt = gunSignal(picture, signal);

  const center = new T.Vector3(), dir = new T.Vector3(), right = new T.Vector3(), up = new T.Vector3(), point = new T.Vector3();
  function frame(target) {
    const { min, max } = subjectBounds(target), model = target.root.matrixWorld;
    center.addVectors(min, max).multiplyScalar(.5).applyMatrix4(model);
    dir.subVectors(mainCamera.position, center);
    const bearing = Math.atan2(dir.x, dir.z) + .34;
    dir.set(Math.sin(bearing), target.kind === 'air' ? .22 : .43, Math.cos(bearing)).normalize();
    right.set(dir.z, 0, -dir.x).normalize();
    up.crossVectors(dir, right);
    const scale = camera.projectionMatrix.elements[5] / (target.kind === 'air' ? .96 : .89);
    let distance = 3;
    for (let i = 0; i < 8; i++) {
      point.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z).applyMatrix4(model).sub(center);
      distance = Math.max(distance, point.dot(dir) + scale * Math.max(Math.abs(point.dot(right)), Math.abs(point.dot(up))));
    }
    camera.position.copy(center).addScaledVector(dir, distance);
    camera.lookAt(center);
    ground.position.set(center.x, field.height(center.x, center.z, center.y) - .08, center.z);
    return distance;
  }

  const viewport = new T.Vector4(), scissor = new T.Vector4();
  let targetBefore, faceBefore, levelBefore, scissorBefore, clearBefore, redrawBefore, shadowAutoBefore;
  let calls, triangles, points, lines;
  function save() {
    targetBefore = renderer.getRenderTarget();
    faceBefore = renderer.getActiveCubeFace(); levelBefore = renderer.getActiveMipmapLevel();
    renderer.getViewport(viewport); renderer.getScissor(scissor);
    scissorBefore = renderer.getScissorTest();
    clearBefore = renderer.autoClear;
    redrawBefore = renderer.shadowMap.needsUpdate;
    shadowAutoBefore = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = renderer.shadowMap.needsUpdate = false;
    const info = renderer.info.render;
    calls = info.calls; triangles = info.triangles; points = info.points; lines = info.lines;
  }
  function restore() {
    renderer.setRenderTarget(null);
    renderer.setViewport(viewport);
    renderer.setScissor(scissor);
    renderer.setScissorTest(scissorBefore);
    renderer.setRenderTarget(targetBefore, faceBefore, levelBefore);
    renderer.autoClear = clearBefore;
    renderer.shadowMap.needsUpdate = redrawBefore;
    renderer.shadowMap.autoUpdate = shadowAutoBefore;
    restoreCounts(renderer.info, calls, triangles, points, lines);
  }

  const subjectsGroup = new T.Group();
  const pool = sightPool(subjectsGroup, ground, apart ? 8192 : 1024);
  function placeSubject(object, hp, subjects) {
    if (object === hp || object.userData.lodOutgoing) return;
    const detail = gunDetail(object);
    if (!object.visible && !detail) return;
    if (object.isMesh && camera.layers.test(object.layers)) {
      const picture = pool.select(object, detail);
      if (subjects) {
        subjects.push(picture);
        picture.visible = false;
      }
    }
    for (const child of object.children) placeSubject(child, hp, subjects);
  }

  function renderTarget(view) {
    const target = view.target, root = target.root;
    try {
      root.updateWorldMatrix(true, true);
      placeSubject(root, target.hpGroup);
      const turret = target.turretGrp;
      if (view.phase === 'blast' && turret?.parent && turret.parent !== target.bodyPivot) {
        turret.updateWorldMatrix(true, true);
        placeSubject(turret, target.hpGroup);
      }
      placeSubject(flame);
      placeSubject(sprite);
      for (const shot of projectiles) if (shot.owner === target || shot.homingTarget === target) placeSubject(shot.grp);
      for (const bomb of freeFallBombs) if (bomb.owner === target) placeSubject(bomb.grp);
      const distance = frame(target);
      renderer.setRenderTarget(picture);
      renderer.render(scene, camera);
      return distance;
    } finally {
      pool.hide();
    }
  }

  function rankFor(source, target, engaging) {
    if (!target?.alive || !target.root.visible || field.targetLock.suppressed(target)) return 0;
    // 화면 안에 있는지는 0.1초에 한 번 본다. 한 표적을 노리는 무기와 날아가는 미사일이 같은 값을 쓴다.
    const since = field.tick - target.lookedAt;
    if (!(since >= 0 && since < 6)) {
      const screen = project(target, mainCamera, screenWidth(), screenHeight());
      target.lookedAt = field.tick; target.onScreen = screen.inside; target.screenShare = screen.share;
    }
    return gunPriority(source, target, target.onScreen, target.screenShare, engaging);
  }
  function offer(source, target, rank, fresh = false) {
    const previous = tracking[source];
    director.offer(source, target, rank, fresh || previous.target !== target || previous.rank !== rank);
    previous.target = rank ? target : null;
    previous.rank = rank;
  }

  const history = debug ? [] : null;
  const groundRequests = debug ? { inside: 0, outside: 0 } : null;
  const receipt = debug ? { view: director.view, history, groundRequests, shown: false } : null;
  let last, lastSource, lastRank, lastPhase, alternate = false;
  if (receipt) field.gun = receipt;
  return {
    counts: pool.counts,
    unitWarm: () => unitWarm(renderer, scene, picture, camera),
    async warm(prepare) {
      let compiling;
      const objects = [flame, sprite, ...bombParts];
      for (const kind of ['main', 'enemyShell', 'grenade', 'podMissile', 'missile', 'enemyRocket', 'enemyTracer', 'tracer']) objects.push(projectileShape(kind));
      save();
      try {
        // 탄과 폭탄은 실제 모형과 지오메트리·재질을 나눠 쓴다.
        borrow.children.push(...objects);
        renderer.setRenderTarget(picture);
        renderer.initRenderTarget(picture);
        compiling = renderer.compileAsync(scene, camera);
      } finally { borrow.children.length = 0; restore(); }
      await compiling;
      const meshes = [];
      for (const object of objects) placeSubject(object, undefined, meshes);
      for (const mesh of meshes) await prepare(() => {
        const { geometry } = mesh, { start, count } = geometry.drawRange, instances = mesh.count;
        const sort = renderer.sortObjects;
        save();
        try {
          renderer.sortObjects = false;
          geometry.setDrawRange(start, Math.min(3, count));
          if (mesh.isInstancedMesh) mesh.count = Math.min(1, instances);
          mesh.visible = true;
          borrow.children.push(mesh);
          renderer.setRenderTarget(picture);
          renderer.render(scene, camera);
        } finally {
          renderer.sortObjects = sort;
          mesh.visible = false;
          borrow.children.length = 0;
          geometry.setDrawRange(start, count);
          if (mesh.isInstancedMesh) mesh.count = instances;
          restore();
        }
      });
      pool.hide();
      scene.add(subjectsGroup);
      save();
      try {
        // compile만 호출하면 첫 등장 때 화면 변환과 글자 텍스처를 처음 그린다.
        crt.warm(renderer);
        renderer.setRenderTarget(picture);
        renderer.render(scene, camera);
        crt.bake(renderer, 0, false, false, 1);
        renderer.setRenderTarget(null);
        renderer.autoClear = false;
        renderer.setViewport(0, 0, 1, 1);
        renderer.setScissor(0, 0, 1, 1);
        renderer.setScissorTest(true);
        crt.draw(renderer, 'OFFLINE');
      } finally { restore(); }
    },
    draw() {
      const now = field.clock;
      director.begin(now);
      let pod = null, podRank = 0;
      for (let i = projectiles.length - 1; i >= 0; i--) {
        const shot = projectiles[i];
        if (shot.kind !== 'podMissile') continue;
        const rank = rankFor('pod', shot.homingTarget, true);
        if (rank && (!podRank || rank < podRank)) { pod = shot.homingTarget; podRank = rank; }
        if (podRank === 1) break;
      }
      offer('pod', pod, podRank);
      const main = late.mainTarget, aligned = field.mainAligned && field.mainInRange;
      const mainRank = rankFor('main', main, aligned);
      offer('main', main, mainRank);
      // 같은 부포가 여러 문이면 가장 급한 한 문을 낸다. 급함이 같으면 방금 쏜 문, 다음은 보고 있던 표적이다.
      for (const source of turretSources) {
        const shot = groundFire[source], watched = tracking[source].target;
        let target = null, rank = 0, fresh = false;
        for (const { userData: mod } of weaponModules) {
          if (mod.id !== source) continue;
          const engaging = !shot || shot.target === mod.target && now <= shot.until;
          const each = rankFor(source, mod.target, engaging);
          if (!each) continue;
          const news = Boolean(shot) && engaging && shot.fresh;
          if (rank && (each > rank || each === rank && (fresh || !news && mod.target !== watched))) continue;
          target = mod.target; rank = each; fresh = news;
        }
        offer(source, target, rank, fresh);
        if (groundRequests && fresh) groundRequests[rank === 3 ? 'outside' : 'inside']++;
        if (shot) shot.fresh = false;
      }
      const view = director.finish(aligned && mainRank ? main : null);
      const signalChanged = last !== view.target || lastPhase !== view.phase;
      const changed = last !== view.target || lastSource !== view.source || lastRank !== view.rank;
      if (changed && history) {
        if (history.length) history.at(-1).end ??= now;
        if (view.target) history.push({ id: view.target.id, source: view.source, rank: view.rank, start: now });
      }
      last = view.target; lastSource = view.source; lastRank = view.rank; lastPhase = view.phase;
      if (receipt) receipt.shown = false;
      if (view.phase === 'hidden' || !display.viewport.z) { alternate = false; return; }
      alternate = signalChanged || !alternate;
      save();
      try {
        renderer.autoClear = true;
        if (alternate && view.phase !== 'lost') {
          const live = view.phase === 'blast' || view.phase === 'live' && !director.switching();
          const distance = live ? renderTarget(view) : 1;
          crt.bake(renderer, now, live, view.target.kind === 'air', distance);
        }
        renderer.setRenderTarget(null);
        renderer.autoClear = false;
        const at = display.onPicture();
        renderer.setViewport(at); renderer.setScissor(at); renderer.setScissorTest(true);
        const text = view.phase === 'offline' ? (Math.floor((now - view.since) * 6) % 2 ? '' : 'OFFLINE') : gunTags[view.source];
        crt.draw(renderer, text);
        if (receipt) receipt.shown = true;
      } finally { restore(); }
    },
    dispose() {
      delete field.gunShot;
      if (debug) delete field.gun;
      display.dispose(); crt.dispose(); picture.dispose(); picture.depthTexture.dispose(); signal.dispose();
      ground.geometry.dispose(); ground.material.dispose();
    },
  };
}
