// 정본: [강의 거울](../../../design/RENDERING-STRATEGY-CANON.md)
// 그림을 그리기 전에 물의 거울을 그린다. 시야에 든 물이 없거나 모두 건물에 가렸으면 그리지 않는다.
import * as THREE from 'three';
import { coveredByBuildings } from '../shared/building-cover.js';
import { mirrorChoice } from './mirror-choice.js';
import { farPace, riverSight, streamPace } from './river-sight.js';
import { drawRules } from '../shared/draw-rules.js';
import { mirrorSight } from '../shared/mirror-sight.js';
import { towersOf } from './mirror-cut.js';

const half = 480, later = () => {};
/** 가운데가 (x, z)인 조각이 눈에서 `end` m 밖에 있는가. */
const farFrom = ([x, z], eye, end) => Math.hypot(Math.max(0, Math.abs(x - eye.x) - half), Math.max(0, Math.abs(z - eye.z) - half)) > end;

const open = (camera, { min, max }) => !coveredByBuildings(camera, min.x, min.y, min.z, max.x, max.y, max.z);

/** `tiles()` 는 선 조각들, `reach` 는 그 가운데가 보는 지점에서 이만큼(m) 안인 조각만 본다. `riverLevel(x, z)` 는 강의 높이다. */
export function waterMirror(gl, { mirror, tiles, reach, riverLevel }) {
  const river = riverSight(gl), stream = riverSight(gl, streamPace), choice = mirrorChoice(), view = new THREE.Frustum(), matrix = new THREE.Matrix4(), hidden = [];
  // 같은 시점에서는 거울의 그림과 그때의 투영 행렬을 함께 쓴다. 물결과 섬광은 본 그림에서 매 장 움직인다.
  const pictured = new Float32Array(16), aim = new THREE.Vector3(), groups = [], lights = [], counts = [];
  let frame = 0, renew = 0, eye, height;
  const look = (sight, away, open, camera, fighting) => {
    if (away === Infinity || !open) { sight.away(away < Infinity); return false; }
    return sight.seen(camera, fighting ? away : 0);
  };
  /** 거울의 끝 밖에 선 조각을 숨긴다. 높이 솟은 전용 모형은 남긴다. 통째로 숨겼으면 참이다. */
  function hide(group, tall) {
    const standing = towersOf(group, tall);
    if (!standing.length) { hidden.push(group); return true; }
    for (const child of group.children) if (child.visible && !standing.includes(child)) hidden.push(child);
    return false;
  }
  function drawNearby(renderer, scene, camera, x, y, z, onStream, rule) {
    // 직교 카메라의 자리는 보는 곳에서 멀어 끝을 재지 않는다.
    const end = !camera.isPerspectiveCamera ? Infinity : onStream ? rule.stream : rule.river;
    // 높이가 서서히 자리를 잡을 때 GPU에 같은 값으로 올라가는 장은 구분하지 않는다.
    let keep = frame < renew && eye === camera && Math.fround(y) === height;
    for (let i = 0; keep && i < pictured.length; i++) keep = pictured[i] === Math.fround(matrix.elements[i]);
    const previous = groups.length;
    let n = 0;
    for (const { group, offset, waterLight } of tiles()) {
      if (!group.visible) continue;
      if (farFrom(offset, camera.position, end) && hide(group, rule.tall)) continue;
      const size = group.children?.length;
      if (groups[n] !== group.id || lights[n] !== waterLight || counts[n] !== size) keep = false;
      groups[n] = group.id;
      lights[n] = waterLight;
      counts[n++] = size;
    }
    if (keep && n === previous) { hidden.length = 0; return; }
    groups.length = lights.length = counts.length = n;
    renew = 0;
    const { shadowMap, info } = renderer, cast = shadowMap.render, before = info?.render.frame;
    for (const group of hidden) group.visible = false;
    // 그림자는 이어서 그리는 본 그림에 맡긴다. 여기서 그리면 뺀 조각의 그림자가 함께 빠진다.
    shadowMap.render = later;
    try { mirror.draw(renderer, scene, camera, x, y, z, onStream, rule); } finally {
      shadowMap.render = cast;
      for (const group of hidden) group.visible = true;
      hidden.length = 0;
    }
    // 느린 기기에서 거울 자체가 쉰 장은 새 그림으로 세지 않는다.
    if (info && info.render.frame === before) return;
    eye = camera;
    height = Math.fround(y);
    pictured.set(matrix.elements);
    renew = frame + farPace;
  }
  return {
    /** 거울을 읽는 물 메시를 맡는다. */
    watch(mesh) { (mesh.userData.stream ? stream : river).watch(mesh); },
    draw(renderer, scene, camera, { x, z }, fighting) {
      frame++;
      camera.updateMatrixWorld();
      view.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      choice.begin();
      let focus, riverOpen = false, streamOpen = false;
      for (const tile of tiles()) {
        if (!tile.group.visible || !tile.river && !tile.streams || Math.hypot(tile.offset[0] - x, tile.offset[1] - z) >= reach) continue;
        if (tile.river) for (const { box, area } of tile.waterBoxes) if (view.intersectsBox(box)) {
          choice.river(box.distanceToPoint(camera.position), area);
          riverOpen ||= open(camera, box);
        }
        if (tile.streams) {
          const y = tile.streamHeight?.(x, z);
          if (Number.isFinite(y) && y < camera.position.y && view.containsPoint(aim.set(x, y, z))) focus = y;
          for (const { box, area, level, range } of tile.streams) if (view.intersectsBox(box)) {
            choice.stream(box.distanceToPoint(camera.position), area, level, range);
            streamOpen ||= open(camera, box);
          }
        }
      }
      // 시야에 든 물 칸이 모두 건물에 가렸으면 시야에 물이 없을 때처럼 거울을 쉰다. 한 칸이라도 드러나는 장에 바로 다시 그린다.
      let riverDue = look(river, choice.riverAway, riverOpen, camera, fighting), streamDue = look(stream, choice.streamAway, streamOpen, camera, fighting);
      if (!choice.settle(performance.now() / 1000, riverOpen && river.shown, streamOpen && stream.shown, focus)) {
        renew = 0;
        // 비출 물이 없으면 유닛 그림자를 고르는 곳이 거울의 시야를 더 보지 않는다.
        mirrorSight.camera = undefined;
        return;
      }
      if (choice.moved) renew = 0;
      mirror.strength = choice.strength;
      // 다른 물로 옮기면 쉬던 거울도 바로 그린다.
      if (choice.moved) riverDue = streamDue = true;
      if (!(choice.onStream ? streamDue : riverDue)) return;
      const level = choice.onStream ? choice.level : riverLevel(x, z);
      if (level === undefined) return;
      // 하천 칸의 높이는 수면 메시에서 읽었으므로 이미 7cm 떠 있다.
      drawNearby(renderer, scene, camera, x, choice.onStream ? level : level + .07, z, choice.onStream, drawRules({ battle: fighting }).reach.mirror);
    },
    dispose() { river.dispose(); stream.dispose(); },
  };
}
