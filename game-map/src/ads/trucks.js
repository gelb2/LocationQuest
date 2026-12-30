// 정본: [광고 트럭](../../../SKY-ADS-CANON.md#광고-트럭) · [시내버스](../../../SKY-ADS-CANON.md#시내버스)
// 지도를 달리는 차(world-real/traffic.js)에 붙는 광고. 트럭 일부에 LED 광고 상자를 얹고, 시내버스 옆면에 광고를 붙인다. 차의 자리는 교통과 전투의 운전 계산이 정한 행렬을 그대로 읽는다.
// 상자가 묶음 하나, 트럭 화면과 버스 옆면이 함께 묶음 하나이고, 로딩 때 만든 자리를 다시 쓴다.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sendRange } from '../world-real/prop-sets.js';
import { box as farBox, glows } from '../world-real/detail-range/boxes.js';
import { busSize } from '../world-real/bus-model.js';
import { busName, truckName } from '../world-real/traffic.js';
import { argosPictureOf, fitOf, nearestFormat, pictureOf } from './art.js';
import { adScale, adTints, boxShare, ditherOf } from './board-view.js';
import { argosKindOf, argosLayouts, argosVariant } from './argos-ci.js';
import { argosAdvertiser } from './ground-art.js';
import { advertisers } from './catalog.js';
import { formatNames, formats } from './sheet.js';

/** 트럭 셋 가운데 하나, 화면에 드는 것부터 `most`대까지. 상자는 짐칸(x −2.52~0.52, 바닥 1.1m) 위에 앉고 화면은 양옆 2.92×1.46m다. */
export const adTruck = Object.freeze({ every: 3, most: 24, panel: [2.92, 1.46], middle: [-1, 1.9], wide: 1.68 });
/** 시내버스는 모두 옆면 광고를 단다. 양옆 8×2m이고 앞바퀴 위의 앞문은 비워 둔다. */
export const adBus = Object.freeze({ every: 1, most: 32, panel: [8, 2], middle: [-.35, 2.02], wide: busSize.wide * 2 + .08 });

/** 상자 몸체: 화면 테두리를 겸하는 함체, 받침, 뒤의 발전기 문. 차 좌표(앞 +x)다. */
export function truckBox() {
  const [x, y] = adTruck.middle, hue = new THREE.Color(), parts = [['#23282d', 3.04, 1.58, 1.64, x, y, 0], ['#4b5157', 3.04, .06, 1.7, x, 1.1, 0], ['#5f666d', .03, 1.2, 1.2, x - 1.53, y, 0]].map(([color, w, h, d, ...at]) => {
    const geometry = new THREE.BoxGeometry(w, h, d).translate(...at), tone = new Float32Array(geometry.attributes.position.count * 3);
    hue.set(color);
    for (let i = 0; i < tone.length; i += 3) hue.toArray(tone, i);
    geometry.deleteAttribute('uv');
    return geometry.setAttribute('color', new THREE.BufferAttribute(tone, 3));
  });
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return merged;
}
/** 양옆 화면 두 장. 크기 1의 상자에서 마주 보는 두 면이라 자리마다 늘여 쓴다. */
export function truckScreens() {
  const right = new THREE.PlaneGeometry(1, 1).translate(0, 0, .5), left = right.clone().rotateY(Math.PI), merged = mergeGeometries([right, left]);
  right.dispose(); left.dispose();
  return merged;
}

/** 같은 조각에서 이웃한 차끼리, 그리고 이웃한 조각의 첫 차끼리 다른 광고주를 단다. */
export const riderOf = ([column, row] = [0, 0], order) => {
  const index = (order + column + row * 2) % advertisers.length;
  return (index + advertisers.length) % advertisers.length;
};

// 같은 조각에서는 네 광고주가 한 번 돈 다음 소재를 바꾼다.
function vehicleVariant([column, row] = [0, 0], order) {
  return argosVariant((column + row * 3 + Math.floor(order / advertisers.length)) >>> 0);
}

function panelFit(aspect, ratio) {
  const [x, y] = fitOf(aspect, ratio);
  return Float32Array.of(x, .5 - .5 * x, y, .5 - .5 * y);
}

const skin = (size, at) => farBox(size, at, '#ffffff', { paint: true, rough: .6, glow: glows.sign });
/** 광고 면이 19화소보다 작을 때의 모습. 가까운 모형을 감싼다. */
const farAds = [[skin([3.08, 1.64, 1.74], [...adTruck.middle, 0])], [skin([adBus.panel[0] + .04, adBus.panel[1] + .04, adBus.wide + .04], [...adBus.middle, 0])]];

/** 트럭과 버스의 광고. `cards`: 움직이는 것의 상자 묶음(detail-range/boxes.js). `material`: 광고 면 재질, `body`: 함체 재질, `lamps`: 빛 묶음 번호 { truck, bus }. */
export function movingAds({ scene, cards, material, body, lamps }) {
  const group = new THREE.Group(), box = truckBox(), faces = truckScreens(), room = adTruck.most + adBus.most;
  const kinds = [{ ...adTruck, name: truckName, boxed: true, lamp: lamps.truck, led: 1 }, { ...adBus, name: busName, boxed: false, lamp: lamps.bus, led: 0 }].map(kind => {
    const aspect = kind.panel[0] / kind.panel[1], format = nearestFormat(aspect), argos = argosKindOf(aspect);
    const { width, height } = argosLayouts[argos];
    return { ...kind, format, fit: panelFit(aspect, formats[formatNames[format]]), argos, argosFit: panelFit(aspect, width / height), fleets: [], count: 0 };
  });
  const column = name => { const attribute = new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4).setUsage(THREE.DynamicDrawUsage); faces.setAttribute(name, attribute); return attribute; };
  const paint = column('aPanel'), fit = column('aFit');
  for (const [geometry, size] of [[box, adTruck.most], [faces, room]]) geometry.setAttribute('coverOwner', new THREE.InstancedBufferAttribute(new Uint16Array(size), 1));
  // 해의 그림자 지도는 서 있는 것만 담는다. 달리는 차를 담으면 차가 떠난 자리에 그림자가 남는다.
  const make = (geometry, look, name, size) => {
    const mesh = new THREE.InstancedMesh(geometry, look, size);
    mesh.name = name; mesh.count = 0; mesh.visible = false; mesh.boundingSphere = new THREE.Sphere(); mesh.matrixAutoUpdate = false; mesh.receiveShadow = true;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(mesh);
    return mesh;
  };
  const boxes = make(box, body, 'Ad truck boxes', adTruck.most), screens = make(faces, material, 'Ad moving screens', room), here = new Float32Array(16), own = cards?.owner(), nowhere = [0, 0], low = [0, 0, 0], high = [0, 0, 0];
  let changed = false;
  group.name = 'Ad traffic';
  // 위에서 본 정지 그림에서도 차와 함께 움직인다.
  group.userData.moving = true;
  scene.add(group);
  /** 자리 `slot` 의 그림이 바뀌었을 때만 적는다. */
  function dress(slot, kind, rider, tile, order) {
    // 화면에 들어온 차례가 바뀌어도 같은 차는 본래 문안을 쓴다.
    const ci = rider === argosAdvertiser, coords = ci ? kind.argosFit : kind.fit;
    const picture = ci ? argosPictureOf(kind.argos, vehicleVariant(tile, order)) : pictureOf(rider, kind.format);
    const at = slot * 4;
    if (paint.array[at] === picture && paint.array[at + 1] === kind.lamp && paint.array[at + 3] === kind.led && fit.array[at] === coords[0]) return;
    paint.array[at] = picture; paint.array[at + 1] = kind.lamp; paint.array[at + 2] = 1; paint.array[at + 3] = kind.led;
    fit.array.set(coords, at);
    changed = true;
  }
  /** 차 행렬 `here` 의 옆면에 광고 면을 놓는다. */
  function hang(slot, { panel: [w, h], middle: [mx, my], wide }) {
    const face = screens.instanceMatrix.array, b = slot * 16;
    for (let k = 0; k < 3; k++) {
      face[b + k] = here[k] * w; face[b + 4 + k] = here[4 + k] * h; face[b + 8 + k] = here[8 + k] * wide;
      face[b + 12 + k] = here[12 + k] + here[k] * mx + here[4 + k] * my;
    }
    face[b + 3] = face[b + 7] = face[b + 11] = 0; face[b + 15] = 1;
  }
  return {
    group,
    get drawn() { return { trucks: kinds[0].count, buses: kinds[1].count }; },
    /** 들어선 조각의 트럭과 버스 묶음을 다시 찾는다. 장면 → 지도 → 조각 → 움직이는 묶음 → 차 순서로 네 단만 본다. */
    look() {
      for (const kind of kinds) kind.fleets.length = 0;
      for (const map of scene.children) for (const tile of map.children) for (const part of tile.children) {
        if (part.userData.moving) for (const mesh of part.children) for (const kind of kinds) if (mesh.name === kind.name) kind.fleets.push(mesh);
      }
    },
    /** 그리기 전: 트럭과 버스의 자리를 옮겨 적는다. 화면 밖이거나 건물에 가려 그리지 않는 차는 크기가 0이라 광고도 없다(world-real/traffic-view.js). */
    update(camera, seconds) {
      const { x, y, z } = camera.position, scale = adScale(camera), flat = !camera.isPerspectiveCamera;
      let total = 0;
      changed = false;
      own?.begin();
      low.fill(Infinity); high.fill(-Infinity);
      for (let n = 0; n < kinds.length; n++) {
        const kind = kinds[n], { fleets, every, most, boxed, panel } = kind;
        kind.count = 0;
        for (let f = 0; f < fleets.length; f++) {
          const mesh = fleets[f], { places, ads, tile } = mesh.userData;
          if (!mesh.parent?.visible || !mesh.parent.parent?.visible) continue;
          // 화면에 드는 차만 앞에서부터 담는 묶음이라 자리는 따로 적힌 것을 읽는다(traffic.js).
          const { elements: e } = mesh.matrixWorld;
          for (let at = 0, i = 0; at < places.length; at += every * 16, i++) {
            // 부서졌거나 비켜 있거나 그리지 않는 차는 크기가 0이다.
            if (places[at] ** 2 + places[at + 2] ** 2 < .1) { ads.step[i] = -1; continue; }
            for (let k = 0; k < 16; k++) here[k] = places[at + k];
            for (let k = 12; k < 15; k++) here[k] += e[k];
            const share = boxShare(ads, i, flat ? 1 : Math.hypot(here[12] - x, here[13] - y, here[14] - z), scale, panel[0], seconds);
            if (share === undefined) continue;
            const rider = riderOf(tile, i);
            if (share) own?.put(farAds[n], here, 0, nowhere, adTints, rider * 3, ditherOf(share));
            if (share >= 1 || kind.count === most) continue;
            if (boxed) boxes.instanceMatrix.array.set(here, kind.count * 16);
            dress(total, kind, rider, tile, i);
            hang(total, kind);
            for (let k = 0; k < 3; k++) { low[k] = Math.min(low[k], here[12 + k]); high[k] = Math.max(high[k], here[12 + k]); }
            kind.count++; total++;
          }
        }
      }
      const cased = kinds[0].count;
      boxes.count = cased; boxes.visible = cased > 0; screens.count = total; screens.visible = total > 0;
      if (cased) sendRange(boxes.instanceMatrix, cased * 16);
      if (!total) return;
      sendRange(screens.instanceMatrix, total * 16);
      // 차의 자리를 모두 싸고, 버스의 반보다 넉넉히 키운 구다.
      for (const { boundingSphere } of [boxes, screens]) {
        boundingSphere.center.set((low[0] + high[0]) / 2, (low[1] + high[1]) / 2, (low[2] + high[2]) / 2);
        boundingSphere.radius = Math.hypot(high[0] - low[0], high[1] - low[1], high[2] - low[2]) / 2 + busSize.half + 2;
      }
      if (changed) { sendRange(paint, total * 4); sendRange(fit, total * 4); }
    },
    dispose() { if (own) cards.drop(own); scene.remove(group); for (const mesh of [boxes, screens]) mesh.dispose(); box.dispose(); faces.dispose(); },
  };
}
