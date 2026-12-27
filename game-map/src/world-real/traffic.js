import * as THREE from 'three';
import { driveRouteSteps } from '../mapped/drives.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { busRoutes } from '../mapped/bus-routes.js';
import { imageTexture } from '../surfaces.js';
import { busModel, busPaints, busSize } from './bus-model.js';
import { carMaterial, carModel } from './car-model.js';
import { paints } from './parked-cars.js';
import { wading, wayHeights } from '../mapped/road-height.js';
import { touch } from './picture-size.js';

const gap = 95;
/** 트럭 묶음의 이름. 광고 트럭(ads/trucks.js)이 이 묶음의 자리를 읽는다. */
export const truckName = 'Moving trucks';
/** 시내버스 묶음의 이름과 한 방향에서 버스 사이의 거리(m). 옆면 광고도 이 묶음의 자리를 읽는다. */
export const busName = 'Moving buses';
const busGap = 260;
/** 터치 기기는 4.5m 차가 화면에서 이보다 작아지면 단순한 모형으로 그린다. 세로 663화소 화면의 46화소로, 전투의 보통 시야각에서 80m 안팎이다. */
const plainCar = 46 / 663;
/** 화면 옆으로 이만큼(m) 벗어난 차까지 그린다. 강 거울은 같은 방위를 아래에서 보므로 이 여유 안에 든다. */
const beside = 16;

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

/** `battle` 은 전투가 있는 지도가 준다(battle/drivers.js). `meet` 는 차를 세울 때 한 번 알리고, `lost` 는 전투에서 잃은 차인지 답한다.
 * `buses` 는 넓은 길에 시내버스를 함께 세운다. 광고를 켠 서울 지도만 준다(SKY-ADS-CANON.md 시내버스).
 * `drive` 는 전투가 화면에 있는 동안에만 답한다. 그때는 차의 자리를 길 위의 시각 대신 운전하는 쪽에서 받는다. */
export function* trafficSteps(group, data, height, battle, buses) {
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
  if (!cars.length) return { update() {}, light() {}, keepClear() {} };
  yield;
  const kinds = ['sedan', 'suv', 'sedan', 'truck', ...battle ? ['van'] : []], kindOf = index => index < firstBus ? kinds[(cars[index].color + index) % kinds.length] : 'bus', material = carMaterial('Moving cars');
  // 전투의 부서진 차 모형에는 시내버스가 없다. 밟히거나 터진 버스는 승합차의 잔해로 남는다.
  battle?.meet({ routes, cars, kindOf: index => index < firstBus ? kindOf(index) : 'van' });
  const bodies = [...new Set([...firstBus ? kinds : [], ...cars.length > firstBus ? ['bus'] : []])].map(kind => {
    const own = cars.map((car, index) => [car, index]).filter(([, index]) => kindOf(index) === kind);
    // 가까운 모형과 먼 모형. 화면에 드는 차만 앞에서부터 담으므로 자리마다 어느 차인지 적는다.
    const fleets = [false, ...touch ? [true] : []].map(simple => {
      const model = kind === 'bus' ? busModel(simple) : carModel(kind, simple);
      const mesh = new THREE.InstancedMesh(model, material, Math.max(1, own.length));
      // Every body carries colours, so the shared material keeps one shader.
      mesh.setColorAt(0, paints[0]);
      mesh.count = own.length;
      return { mesh, holds: new Int32Array(mesh.count || 1).fill(-1), next: 0, painted: false };
    });
    // 옆면 광고는 화면에 들지 않은 트럭과 버스까지 같은 차례로 읽는다.
    if (kind === 'truck' || kind === 'bus') { fleets[0].mesh.name = kind === 'bus' ? busName : truckName; Object.assign(fleets[0].mesh.userData, { places: new Float32Array(own.length * 16), tile: data.manifest.tile }); }
    return { fleets, cars: own.map(([, index]) => index) };
  });
  yield;
  const soft = imageTexture(64, (ctx, size) => {
    for (let edge = 0; edge < 20; edge++) {
      ctx.fillStyle = `rgba(255,255,255,${edge / 110})`;
      ctx.beginPath();
      ctx.roundRect(edge, edge, size - edge * 2, size - edge * 2, 20 - edge);
      ctx.fill();
    }
  }, false);
  const shade = new THREE.InstancedMesh(new THREE.PlaneGeometry(5.6, 3).rotateX(-Math.PI / 2).translate(0, .04, 0),
    new THREE.MeshBasicMaterial({ color: '#0b0e11', alphaMap: soft, transparent: true, opacity: .8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8 }), cars.length);
  const pair = (x, y) => mergeGeometries([-.56, .56].map(z => new THREE.BoxGeometry(.06, .15, .34).translate(x, y, z)));
  const lamps = new THREE.InstancedMesh(pair(2.24, .66), new THREE.MeshBasicMaterial({ color: '#fff3cf' }), cars.length);
  const tails = new THREE.InstancedMesh(pair(-2.28, .76), new THREE.MeshBasicMaterial({ color: '#e0382b' }), cars.length);
  // Light of the headlamps on the road ahead.
  const beam = new THREE.InstancedMesh(new THREE.PlaneGeometry(11, 4.6).rotateX(-Math.PI / 2).translate(7.4, .06, 0),
    new THREE.MeshBasicMaterial({ color: '#8a744a', map: imageTexture(64, (ctx, size) => {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, size, size);
      const glow = ctx.createRadialGradient(10, 32, 1, 20, 32, 31);
      glow.addColorStop(0, '#fff');
      glow.addColorStop(.35, '#777');
      glow.addColorStop(1, '#000');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, size, size);
    }, false), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -9 }), cars.length);
  // 바닥 그늘과 등은 승용차에 맞춘 모형이다. 버스에는 길이와 폭을 늘여 쓴다.
  const stretch = new Map([[shade, new THREE.Matrix4().makeScale(2.3, 1, 1.25)], [lamps, new THREE.Matrix4().makeScale(2.6, 1.24, 1.57)], [tails, new THREE.Matrix4().makeScale(2.55, 1.47, 1.75)], [beam, new THREE.Matrix4().makeTranslation(3.5, 0, 0)]]), long = new THREE.Matrix4();
  const under = [shade, lamps, tails, beam], shelves = bodies.flatMap(({ fleets }) => fleets), meshes = [...under, ...shelves.map(({ mesh }) => mesh)];
  const homes = new Array(cars.length);
  for (const { fleets, cars: own } of bodies) own.forEach((index, order) => { homes[index] = { fleets, places: fleets[0].mesh.userData.places, order }; });
  // 조각의 차를 모두 싸는 구. 전투에서는 차가 길을 벗어나므로 자리를 받을 때마다 다시 잰다. 구가 시야에 없으면 그 조각의 차를 건너뛴다.
  const spread = new THREE.Box3().setFromPoints(routes.flatMap(route => route.points)), bounds = spread.getBoundingSphere(new THREE.Sphere()), margin = 16;
  bounds.radius += margin;
  const streets = bounds.clone();
  for (const mesh of meshes) {
    mesh.boundingSphere = bounds;
    group.add(mesh);
  }
  lamps.visible = tails.visible = beam.visible = false;
  // The drivers turn their lamps on one after another while the street lamps come up.
  let glow = 0;
  const dark = new THREE.Matrix4().makeScale(0, 0, 0), lampOf = index => glow > (index * .618034) % 1 * .95 ? model.matrix : dark;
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

  const facing = new THREE.Vector3(), right = new THREE.Vector3(), eye = new THREE.Vector3();
  let wide = 0, plainFrom = 0, looking = false, shown = 0;
  /** 이번 그림에 담을 차를 고르기 시작한다. 평행 투영이나 카메라가 없는 곳은 모두 담는다. */
  function open(camera) {
    looking = Boolean(camera?.isPerspectiveCamera);
    shown = 0;
    for (const shelf of shelves) { shelf.next = 0; shelf.painted = false; }
    if (!looking) return;
    const { elements } = camera.projectionMatrix;
    eye.copy(camera.position); facing.set(0, 0, -1).applyQuaternion(camera.quaternion); right.set(1, 0, 0).applyQuaternion(camera.quaternion);
    wide = 1 / elements[0];
    plainFrom = 4.5 * elements[5] / 2 / plainCar;
  }
  /** `model` 에 놓인 차 `index` 를 화면에 들면 담는다. */
  function settle(index) {
    const { fleets, places, order } = homes[index], { position: { x, y, z }, scale } = model;
    model.updateMatrix();
    if (places) model.matrix.toArray(places, order * 16);
    if (!scale.x) return;
    let shelf = fleets[0];
    if (looking) {
      const dx = x - eye.x, dy = y - eye.y, dz = z - eye.z, depth = dx * facing.x + dy * facing.y + dz * facing.z;
      if (depth < -beside || Math.abs(dx * right.x + dy * right.y + dz * right.z) > Math.max(0, depth) * wide + beside) return;
      if (fleets[1] && dx * dx + dy * dy + dz * dz > (cars[index].long ? 6 : 1) * plainFrom * plainFrom) shelf = fleets[1];
    }
    for (const mesh of under) if (mesh.visible) {
      const at = mesh === shade ? model.matrix : lampOf(index);
      mesh.setMatrixAt(shown, cars[index].long ? long.multiplyMatrices(at, stretch.get(mesh)) : at);
    }
    shown++;
    const slot = shelf.next++;
    shelf.mesh.setMatrixAt(slot, model.matrix);
    if (shelf.holds[slot] !== index) { shelf.holds[slot] = index; shelf.mesh.setColorAt(slot, cars[index].paint ?? paints[cars[index].color]); shelf.painted = true; }
  }
  function close() {
    for (const mesh of under) { mesh.count = shown; if (mesh.visible) mesh.instanceMatrix.needsUpdate = true; }
    for (const { mesh, next, painted } of shelves) { mesh.count = next; if (next) mesh.instanceMatrix.needsUpdate = true; if (painted) mesh.instanceColor.needsUpdate = true; }
  }

  return {
    /** `camera` 의 자리는 이 조각의 좌표다. */
    update(seconds, camera) {
      open(camera);
      const crew = battle?.drive(seconds);
      if (crew) {
        spread.makeEmpty();
        for (let index = 0; index < cars.length; index++) {
          const here = crew.pose(index, model);
          if (here) spread.expandByPoint(model.position);
          model.scale.setScalar(here ? 1 : 0);
          settle(index);
        }
        spread.getBoundingSphere(bounds);
        bounds.radius += margin;
        close();
        return;
      }
      bounds.copy(streets);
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
    light(level) { glow = level; lamps.visible = tails.visible = beam.visible = level > 0; },
  };
}
