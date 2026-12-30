import * as THREE from 'three';
import { driveRouteSteps } from '../mapped/drives.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { busRoutes } from '../mapped/bus-routes.js';
import { imageTexture } from '../surfaces.js';
import { busFar, busModel, busPaints, busSize } from './bus-model.js';
import { carFar, carMaterial, carModel } from './car-model.js';
import { streetBoxes } from './detail-range/boxes.js';
import { instanceDither } from './lod.js';
import { paints } from './parked-cars.js';
import { trafficView } from './traffic-view.js';
import { wading, wayHeights } from '../mapped/road-height.js';

const gap = 95;
/** 트럭 묶음의 이름. 광고 트럭(ads/trucks.js)이 이 묶음의 자리를 읽는다. */
export const truckName = 'Moving trucks';
/** 시내버스 묶음의 이름과 한 방향에서 버스 사이의 거리(m). 옆면 광고도 이 묶음의 자리를 읽는다. */
export const busName = 'Moving buses';
const busGap = 260;
/** 승용차와 버스의 길이와 높이(m). 화소는 긴 변으로 잰다. */
const carSize = [4.6, 1.95], busLong = [busSize.half * 2, 3.32];
/** 먼 차를 그리는 상자 묶음의 이름. 강 거울에도 비친다. */
export const movingCards = 'Impostor movingCar';

/** 넓은 길의 버스를 길 목록 뒤에 잇는다. 전투의 운전은 이웃한 번호의 두 길을 마주 오는 차로로 읽으므로(battle/driver-lanes.js) 늘 짝을 맞춘다. */
function busCars(data, lay, routes) {
  const cars = [];
  for (const lines = busRoutes(data); lines.length;) {
    const pair = lines.splice(0, 2), laid = pair.flatMap(({ points }) => lay(points));
    if (laid.length < 2) continue;
    if (routes.length % 2) {
      const { points, marks, length } = routes.at(-1);
      routes.push({ points: points.toReversed(), marks: marks.map(mark => length - mark).toReversed(), length });
    }
    routes.push(...laid);
    laid.forEach((route, side) => {
      if (pair[side].empty) return;
      const count = Math.floor(route.length / busGap), line = routes.length / 2 + side;
      // 전투의 잔해는 주차한 차의 칠 가운데 가까운 색을 쓴다(파랑, 회색).
      for (let index = 0; index < count; index++) cars.push({ route, start: (index + line * 37 % 10 / 10) * route.length / count, speed: 8.6 + line % 3 * .5, color: (line + index) % 2 ? 3 : 5, paint: busPaints[(line + index) % 2], long: true, part: 1 });
    });
  }
  return cars;
}

/** 두 네모가 겹치는가. 자리와 앞을 보는 쪽(x, z), 길이와 폭의 절반이다. */
function overlap(ax, az, aux, auz, al, aw, bx, bz, bux, buz, bl, bw) {
  const dx = bx - ax, dz = bz - az, along = Math.abs(aux * bux + auz * buz), aside = Math.abs(aux * buz - auz * bux);
  return Math.abs(dx * aux + dz * auz) < al + bl * along + bw * aside && Math.abs(dx * auz - dz * aux) < aw + bl * aside + bw * along
    && Math.abs(dx * bux + dz * buz) < bl + al * along + aw * aside && Math.abs(dx * buz - dz * bux) < bw + al * aside + aw * along;
}

let sharedSoftMap, sharedBeamMap;
const keepCanvas = (tex, clear) => { tex.onUpdate = () => {}; tex.addEventListener('dispose', clear); return tex; };
export function trafficGlowTextures() {
  if (!sharedSoftMap) sharedSoftMap = keepCanvas(imageTexture(64, (ctx, size) => {
    for (let edge = 0; edge < 20; edge++) {
      ctx.fillStyle = `rgba(255,255,255,${edge / 110})`;
      ctx.beginPath();
      ctx.roundRect(edge, edge, size - edge * 2, size - edge * 2, 20 - edge);
      ctx.fill();
    }
  }, false), () => { sharedSoftMap = undefined; });
  if (!sharedBeamMap) sharedBeamMap = keepCanvas(imageTexture(64, (ctx, size) => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, size, size);
    const glow = ctx.createRadialGradient(10, 32, 1, 20, 32, 31);
    glow.addColorStop(0, '#fff');
    glow.addColorStop(.35, '#777');
    glow.addColorStop(1, '#000');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, size, size);
  }, false), () => { sharedBeamMap = undefined; });
  return [sharedSoftMap, sharedBeamMap];
}

/** `battle` 은 전투가 있는 지도가 준다(battle/drivers.js). `meet` 는 차를 세울 때 한 번 알리고, `lost` 는 전투에서 잃은 차인지 답한다.
 * `buses` 는 넓은 길에 시내버스를 함께 세운다. 광고를 켠 서울 지도만 준다(SKY-ADS-CANON.md 시내버스).
 * `drive` 는 전투가 화면에 있는 동안에만 답한다. 그때는 차의 자리를 길 위의 시각 대신 운전하는 쪽에서 받는다.
 * `boxes` 는 지도 전체가 함께 쓰는 먼 차의 상자 묶음이다. 없으면 이 장면의 것을 만들어 스스로 보낸다. `offset` 은 조각의 자리, `mirrorY` 는 강 거울의 수면이다. */
export function* trafficSteps(group, data, height, battle, buses, { boxes, offset = [0, 0], mirrorY } = {}) {
  const inWater = wading(data);
  const lay = points => {
    const marks = [0];
    for (let index = 1; index < points.length; index++) marks.push(marks[index - 1] + Math.hypot(points[index][0] - points[index - 1][0], points[index][1] - points[index - 1][1]));
    const heights = wayHeights(points, height.levels);
    // 차 한 대보다 길게 다리 밑의 물 위를 지나는 길에는 차를 세우지 않는다.
    if (inWater(points, heights) > 5) return [];
    return [{ points: points.map(([x, z], index) => new THREE.Vector3(x, heights[index] + .03, z)), marks, length: marks.at(-1) }];
  };
  const routes = [];
  for (const points of yield* driveRouteSteps(data)) { routes.push(...lay(points)); yield; }
  const cars = routes.flatMap((route, lane) => {
    const count = Math.floor(route.length / gap);
    return Array.from({ length: count }, (_, index) => ({
      route, start: (index + lane * 37 % 10 / 10) * route.length / count, speed: 8.2 + lane % 4 * .6, color: (lane * 5 + index * 3) % paints.length, part: 1,
    }));
  });
  const firstBus = cars.length;
  if (buses) cars.push(...busCars(data, lay, routes));
  if (!cars.length) return { update() {}, hide() {}, light() {}, keepClear() {}, leave() {} };
  yield;
  const kinds = ['sedan', 'suv', 'sedan', 'truck', ...battle ? ['van'] : []], kindOf = index => index < firstBus ? kinds[(cars[index].color + index) % kinds.length] : 'bus', material = carMaterial('Moving cars');
  battle?.meet({ routes, cars, kindOf });
  const bodies = [...new Set([...firstBus ? kinds : [], ...cars.length > firstBus ? ['bus'] : []])].map(kind => {
    const own = cars.map((car, index) => [car, index]).filter(([, index]) => kindOf(index) === kind);
    // 그리는 차만 앞에서부터 담으므로 자리마다 어느 차인지 적는다.
    const mesh = new THREE.InstancedMesh(kind === 'bus' ? busModel() : carModel(kind), material, Math.max(1, own.length)), dithers = new THREE.InstancedBufferAttribute(new Float32Array(mesh.count), 1);
    mesh.geometry.setAttribute('lodDither', dithers);
    // Every body carries colours, so the shared material keeps one shader.
    mesh.setColorAt(0, paints[0]);
    mesh.count = own.length;
    mesh.name = kind === 'bus' ? busName : kind === 'truck' ? truckName : material.name;
    // 옆면 광고는 그리지 않는 트럭과 버스까지 같은 차례로 읽는다. 그리지 않는 차는 크기가 0이다. `ads` 는 차마다 광고의 단계와 바뀐 때(초)다(ads/board-view.js).
    if (kind === 'truck' || kind === 'bus') Object.assign(mesh.userData, { places: new Float32Array(own.length * 16), ads: { step: new Int8Array(own.length).fill(-1), since: new Float64Array(own.length) }, tile: data.manifest.tile });
    return { mesh, dithers, far: kind === 'bus' ? busFar : carFar[kind], holds: new Int32Array(mesh.count || 1).fill(-1), next: 0, painted: false, faded: false, cars: own.map(([, index]) => index) };
  });
  instanceDither(material);
  yield;
  const [soft, beamMap] = trafficGlowTextures();
  const shade = new THREE.InstancedMesh(new THREE.PlaneGeometry(5.6, 3).rotateX(-Math.PI / 2).translate(0, .04, 0),
    new THREE.MeshBasicMaterial({ color: '#0b0e11', alphaMap: soft, transparent: true, opacity: .8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8 }), cars.length);
  const pair = (x, y) => mergeGeometries([-.56, .56].map(z => new THREE.BoxGeometry(.06, .15, .34).translate(x, y, z)));
  const lamps = new THREE.InstancedMesh(pair(2.24, .66), new THREE.MeshBasicMaterial({ color: '#fff3cf' }), cars.length);
  const tails = new THREE.InstancedMesh(pair(-2.28, .76), new THREE.MeshBasicMaterial({ color: '#e0382b' }), cars.length);
  // Light of the headlamps on the road ahead.
  const beam = new THREE.InstancedMesh(new THREE.PlaneGeometry(11, 4.6).rotateX(-Math.PI / 2).translate(7.4, .06, 0),
    new THREE.MeshBasicMaterial({ color: '#8a744a', map: beamMap, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -9 }), cars.length);
  // 바닥 그늘과 등은 승용차에 맞춘 모형이다. 버스에는 길이와 폭을 늘여 쓴다.
  const stretch = new Map([[shade, new THREE.Matrix4().makeScale(2.3, 1, 1.25)], [lamps, new THREE.Matrix4().makeScale(2.6, 1.24, 1.57)], [tails, new THREE.Matrix4().makeScale(2.55, 1.47, 1.75)], [beam, new THREE.Matrix4().makeTranslation(3.5, 0, 0)]]), long = new THREE.Matrix4();
  const under = [shade, lamps, tails, beam], homes = new Array(cars.length);
  for (const [i, name] of ['Moving shade', 'Moving headlamps', 'Moving tail lamps', 'Moving light'].entries()) under[i].name = name;
  for (const body of bodies) body.cars.forEach((index, order) => { homes[index] = { body, places: body.mesh.userData.places, order }; });
  const cards = boxes ?? streetBoxes(movingCards, { moving: true }), own = cards.owner(), view = trafficView(cars.length, mirrorY);
  // 그리는 차를 모두 싸는 구. 고를 때마다 다시 잰다.
  const spread = new THREE.Box3().setFromPoints(routes.flatMap(route => route.points)), bounds = spread.getBoundingSphere(new THREE.Sphere()), margin = 16;
  bounds.radius += margin;
  // 전투의 차는 길을 벗어나기도 한다.
  const streets = bounds.clone();
  streets.radius += 40;
  for (const mesh of [...under, ...bodies.map(({ mesh }) => mesh)]) {
    mesh.boundingSphere = bounds;
    group.add(mesh);
  }
  if (!boxes) group.add(cards.group);
  lamps.visible = tails.visible = beam.visible = false;
  const nights = new Set([lamps, tails, beam]);
  // The drivers turn their lamps on one after another while the street lamps come up (`lit`).
  let glow = 0;
  const placed = cars.map(() => new THREE.Vector3()), model = new THREE.Object3D(), ahead = new THREE.Vector3();

  function place(car, at, target) {
    const { marks, points } = car.route;
    while (car.part < marks.length - 1 && marks[car.part] < at) car.part++;
    while (car.part > 1 && marks[car.part - 1] > at) car.part--;
    const from = marks[car.part - 1];
    return target.lerpVectors(points[car.part - 1], points[car.part], (at - from) / (marks[car.part] - from || 1));
  }

  const headings = new Float32Array(cars.length * 2);
  /** 차 `index` 가 버스 `bus` 와 겹치는가. */
  const meets = (index, bus) => {
    const { x, y, z } = placed[index], other = placed[bus], half = cars[index].long ? busSize.half : 2.3, wide = cars[index].long ? busSize.wide : .95;
    return Math.abs(x - other.x) < 12 && Math.abs(z - other.z) < 12 && Math.abs(y - other.y) < 3 && overlap(x, z, headings[index * 2], headings[index * 2 + 1], half, wide, other.x, other.z, headings[bus * 2], headings[bus * 2 + 1], busSize.half + .4, busSize.wide + .3);
  };
  /** 버스는 앞뒤 바퀴를 길 위에 올린다. */
  function placeBus(car, at) {
    const { length } = car.route;
    place(car, Math.max(0, at - busSize.axle), model.position);
    place(car, Math.min(length, at + busSize.axle), ahead);
    ahead.sub(model.position);
    model.position.addScaledVector(ahead, .5);
  }

  const hue = [0, 0, 0];
  let shown = false, hidden = false;
  /** 이번 그림에 담을 차를 고르기 시작한다. 그릴 차가 없는 조각이면 거짓이다. */
  function open(camera, seconds, fighting) {
    shown = false;
    for (const mesh of under) mesh.count = 0;
    for (const body of bodies) { body.next = 0; body.painted = body.faded = false; }
    own.begin();
    spread.makeEmpty();
    return view.open(camera, seconds, fighting, glow > 0, streets);
  }
  /** 차 `index` 를 한 단계로 적는다. */
  function stand(index, { body }, stage, dither) {
    const tint = cars[index].paint ?? paints[cars[index].color];
    if (stage) {
      if (stage < 3) own.put(stage === 1 ? body.far.lod : body.far.impostor, model.matrix.elements, 0, offset, tint.toArray(hue), 0, dither);
      return;
    }
    const slot = body.next++;
    body.mesh.setMatrixAt(slot, model.matrix);
    if (body.dithers.array[slot] !== dither) { body.dithers.array[slot] = dither; body.faded = true; }
    if (body.holds[slot] !== index) { body.holds[slot] = index; body.mesh.setColorAt(slot, tint); body.painted = true; }
  }
  /** `model` 에 놓인 차 `index` 를 그릴 것이면 담는다. */
  function settle(index) {
    const home = homes[index], { places, order } = home, { position: { x, y, z }, scale } = model, [size, high] = cars[index].long ? busLong : carSize;
    model.updateMatrix();
    const seen = scale.x > 0 && view.shows(index, x, y, z, size, high, model.matrix.elements), stood = seen && view.body;
    if (places) { model.matrix.toArray(places, order * 16); if (!stood) places.fill(0, order * 16, order * 16 + 12); }
    if (!seen) return;
    shown = true;
    spread.expandByPoint(model.position);
    const fade = view.fade(index), near = view.now[index] === 0 || fade < 1 && view.was[index] === 0, lit = glow > (index * .618034) % 1 * .95;
    // 바닥 그늘은 모형을 그리는 차에만 깐다. 먼 차는 상자의 어두운 아랫단이 그늘을 맡는다. 앞을 비추는 빛은 차체와 따로 화면에 드는지 본다.
    for (const mesh of under) if (mesh === shade ? near && stood : lit && (mesh === beam ? view.beam : stood)) mesh.setMatrixAt(mesh.count++, cars[index].long ? long.multiplyMatrices(model.matrix, stretch.get(mesh)) : model.matrix);
    if (!stood) return;
    stand(index, home, view.now[index], fade < 1 ? 1 + fade : 0);
    if (fade < 1) stand(index, home, view.was[index], -1 - fade);
  }
  function close() {
    for (const mesh of under) { mesh.visible = mesh.count > 0; if (mesh.visible) mesh.instanceMatrix.needsUpdate = true; }
    for (const { mesh, dithers, next, painted, faded } of bodies) {
      mesh.count = next; mesh.visible = next > 0;
      if (next) mesh.instanceMatrix.needsUpdate = true;
      if (painted) mesh.instanceColor.needsUpdate = true;
      if (faded) dithers.needsUpdate = true;
    }
    if (shown) { spread.getBoundingSphere(bounds); bounds.radius += margin; }
    if (!boxes) cards.send();
  }
  const hide = () => { for (const { places } of homes) places?.fill(0); close(); };

  return {
    /** `camera` 의 자리는 이 조각의 좌표다. */
    update(seconds, camera) {
      const crew = battle?.drive(seconds);
      if (!open(camera, seconds, Boolean(crew))) { if (!hidden) hide(); hidden = true; return; }
      hidden = false;
      if (crew) {
        for (let index = 0; index < cars.length; index++) {
          model.scale.setScalar(crew.pose(index, model) ? 1 : 0);
          settle(index);
        }
        close();
        return;
      }
      for (const spot of placed) spot.set(1e6, 0, 0);
      // 큰 버스를 먼저 놓는다. 승용차는 버스와 겹치는 동안 가려져 보이지 않는다.
      for (let order = 0; order < cars.length; order++) {
        const index = (order + firstBus) % cars.length, car = cars[index], at = (car.start + seconds * car.speed) % car.route.length;
        if (car.long) placeBus(car, at);
        else {
          place(car, Math.min(car.route.length, at + 1.6), ahead);
          place(car, at, model.position);
          ahead.sub(model.position);
        }
        if (ahead.lengthSq() > .01) {
          model.rotation.set(0, -Math.atan2(ahead.z, ahead.x), Math.atan2(ahead.y, Math.hypot(ahead.x, ahead.z)), 'YZX');
        }
        // Where two streets meet, the later car waits out of sight instead of overlapping.
        let taken = !car.long && placed.some(other => Math.abs(other.x - model.position.x) < 6 && other.distanceToSquared(model.position) < 25);
        placed[index].copy(model.position);
        if (cars.length > firstBus) {
          const run = Math.hypot(ahead.x, ahead.z) || 1;
          headings[index * 2] = ahead.x / run; headings[index * 2 + 1] = ahead.z / run;
          for (let bus = firstBus; !taken && bus < (car.long ? index : cars.length); bus++) taken = meets(index, bus);
        }
        model.scale.setScalar(taken || car.route.still || battle?.lost(index) ? 0 : 1);
        settle(index);
      }
      close();
    },
    /** No car drives between an eye and what it looks at. */
    keepClear(eye, target) {
      const line = eye && new THREE.Line3(new THREE.Vector3(eye.x, 0, eye.z), new THREE.Vector3(target.x, 0, target.z)), near = new THREE.Vector3();
      for (const route of routes) {
        route.still = Boolean(line) && route.points.some((point, index) => {
          const next = route.points[index + 1];
          if (!next || Math.min(point.distanceToSquared(eye), next.distanceToSquared(eye)) > 3600) return false;
          return Array.from({ length: 9 }, (_, part) => ahead.lerpVectors(point, next, part / 8).setY(0)).some(spot => line.closestPointToPoint(spot, true, near).distanceToSquared(spot) < 27);
        });
      }
    },
    /** 보이지 않는 조각의 차를 모두 거둔다. */
    hide() { if (!hidden) { hidden = true; open(); hide(); } },
    light(level) { glow = level; for (const mesh of nights) mesh.visible = level > 0 && shown && mesh.count > 0; },
    /** 이 조각의 먼 차를 상자 묶음에서 뺀다. */
    leave() { cards.drop(own); if (!boxes) cards.dispose(); },
  };
}
