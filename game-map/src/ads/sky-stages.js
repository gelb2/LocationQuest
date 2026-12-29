// 정본: [모든 오브젝트의 네 조건](../../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건) · [하늘 광고 매체](../../../SKY-ADS-CANON.md#하늘-광고-매체)
// 하늘 광고의 기체를 그림에서 차지하는 화소로 네 모습 가운데 하나로 그린다: 근거리 모형, 원거리 모형, 더 줄인 모형, 로딩 때 찍은 그림판.
import * as THREE from 'three';
import { openCards } from '../cards/index.js';
import { packsCards } from '../pictures/pack.js';
import { coveredByBuildings } from '../shared/building-cover.js';
import { drawRules, fadeSeconds, nearer, pictures, pixelScale, stageOf } from '../shared/draw-rules.js';
import { touch } from '../world-real/picture-size.js';
import { ofMainEye } from '../world-real/stage-pick.js';
import { coarser } from './coarse.js';
import { cardPropellers, propellerFilm } from './propeller-card.js';
import { propellerForm } from './propeller-model.js';

const { airship } = drawRules({ touch }), { cell, looseCell, plainCell } = pictures.unit;
const rule = () => ({ ...pictures.unit, cell: packsCards() ? cell : touch ? plainCell : looseCell });
/** 기체의 가장 긴 변(m). */
function longest(geometry) {
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  return Math.max(max.x - min.x, max.y - min.y, max.z - min.z);
}

/** `world` 는 그림의 크기를, `group` 은 그림판을 달 무리를 준다. `material` 은 하늘에 나는 기체의 재질, `film` 은 그림판을 찍을 때만 입히는 같은 값의 재질이다. */
export function skyStages({ renderer, world, group, material, film = material }) {
  const closers = [], cards = openCards({ renderer, lifetime: { defer: run => closers.push(run) }, rule: rule(), size: [512, 1024], capacity: 1, layer: 0, name: 'Impostor airship', paint: new THREE.MeshStandardMaterial({ name: 'Impostor airship' }) });
  const spinCard = cardPropellers(cards.mesh.material);
  const spot = new THREE.Vector3(), pull = new THREE.Matrix4(), back = new THREE.Matrix4();
  cards.mesh.receiveShadow = false;
  group.add(cards.mesh);

  /** 기체 하나. 가까운 모형부터 받는다. 날이 있는 기체의 `blades` 는 모형마다 축의 날 모양이다. */
  function craft(name, geometries, { kind, blades } = {}) {
    const size = longest(geometries[0]), body = new THREE.Group(), grid = size / airship.lod.px[1];
    const own = coarser(geometries.at(-1), grid), motions = [];
    const made = { body, size, kind, motions, hidden: false, stage: undefined, shown: 0, piece: undefined, panels: [] };
    made.forms = [...geometries, own].map((geometry, i) => {
      if (blades) {
        const { geometry: joined, turn } = propellerForm(kind, geometry, blades[Math.min(i, blades.length - 1)], i === geometries.length ? grid : undefined);
        motions.push(turn);
        if (geometry !== own) geometry.dispose();
        geometry = joined;
      }
      // 하나뿐이지만 지상 광고판의 몸체와 셰이더를 함께 쓰려고 인스턴스로 그린다.
      const mesh = new THREE.InstancedMesh(geometry, material, 1);
      mesh.name = 'Sky ad ' + name;
      body.add(mesh);
      return mesh;
    });
    if (blades) made.filmBody = own;
    body.matrixAutoUpdate = false;
    return made;
  }
  /** 기체에 붙은 것이 모두 정해진 뒤 한 번 부른다. 건물에 가린 기체는 본 화면에서만 빼고, 물에 비친 그림에는 남긴다. */
  function guard(made) {
    made.body.traverse(mesh => {
      if (!mesh.isMesh) return;
      mesh.frustumCulled = true;
      const inView = mesh.intersectsFrustum;
      mesh.intersectsFrustum = frustum => !(made.hidden && ofMainEye(frustum)) && inView.call(mesh, frustum);
    });
  }
  /** 몸체와 회전 잔상을 같은 방향에서 한 번씩 찍는다. */
  async function shoot(made) {
    const mesh = new THREE.Mesh(made.filmBody ?? made.forms.at(-1).geometry, film);
    const propellers = made.kind && propellerFilm(made.kind);
    try {
      made.piece = await cards.shoot({ meshes: [mesh, ...(propellers?.meshes ?? [])], length: made.size, sky: true });
    } finally {
      propellers?.dispose();
      made.filmBody?.dispose();
      made.filmBody = undefined;
    }
  }
  /** 나는 기체를 이 눈에 맞춘다. `body.matrix` 를 적은 뒤, 그리기 전에 부른다. `dt` 는 앞 장에서 지난 시간(초)이다. */
  function stand(made, camera, speed, dt, flightTime = 0) {
    const { body, size, forms, kind, motions, piece, panels } = made, reach = size / 2, { x, y, z } = spot.setFromMatrixPosition(body.matrix), far = spot.distanceTo(camera.position);
    const scale = pixelScale(camera, world.film.picture.height), metres = Math.max(0, far - reach), before = made.stage;
    // 비행선은 198m라 표의 끝(1,750m)에서도 그림판으로 바뀌는 화소보다 크다. 끝을 먼저 본다.
    const gone = !nearer(airship.end, before === undefined ? undefined : before !== airship.gone, metres), stage = made.stage = gone ? airship.gone : Math.min(airship.picture, stageOf(airship, before, metres, scale, size));
    const carded = stage === airship.picture && piece !== undefined;
    made.hidden = coveredByBuildings(camera, x - reach, y - reach, z - reach, x + reach, y + reach, z + reach, speed);
    // 견인기는 몸체와 회전 잔상을 같은 장에서 교체한다.
    const step = kind ? 1 : dt / fadeSeconds;
    made.shown = carded ? Math.min(1, made.shown + step) : Math.max(0, made.shown - step);
    body.visible = !gone;
    const solid = !gone && !(carded && made.shown === 1), at = Math.min(stage, forms.length - 1);
    forms.forEach((mesh, i) => { mesh.visible = solid && i === at; });
    if (solid) motions[at]?.(flightTime);
    cards.begin(camera, scale);
    if (made.shown && !gone && !made.hidden && cards.put(piece, body.matrix, carded ? made.shown : made.shown - 1 || 1)) {
      spinCard(kind, flightTime, cards.pieces[piece].centre);
    }
    cards.end();
    // 그림판은 깊이를 기체의 앞쪽 끝까지 당겨 적는다. 옆면의 광고 판도 같은 비율로 눈 쪽으로 당기면 화면의 자리는 그대로이고 그림판에 묻히지 않는다.
    const near = made.shown ? 1 - Math.min((reach + 2) / far, .51) : 1;
    pull.makeScale(near, near, near).setPosition(camera.position.x * (1 - near), camera.position.y * (1 - near), camera.position.z * (1 - near));
    pull.multiply(body.matrix).premultiply(back.copy(body.matrix).invert());
    for (const { mesh, place } of panels) { mesh.matrix.multiplyMatrices(pull, place); mesh.matrixWorldNeedsUpdate = true; }
  }
  return {
    craft, guard, shoot, stand, cards,
    /** 옆면의 광고 판. `place` 는 기체에서의 제자리다. */
    panel(made, mesh) {
      mesh.updateMatrix();
      mesh.matrixAutoUpdate = false;
      made.panels.push({ mesh, place: mesh.matrix.clone() });
      made.body.add(mesh);
    },
    /** 다 찍은 뒤 부른다. 찍는 자리를 놓는다. */
    done: () => cards.done(),
    /** 매체를 거뒀다. */
    clear(made) { made.stage = undefined; made.shown = 0; cards.mesh.visible = false; },
    dispose() { cards.mesh.removeFromParent(); for (const run of closers.toReversed()) run(); },
  };
}
