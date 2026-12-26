// 정본: [지도의 서울 행사](../../../design/UI-CANON.md#지도의-서울-행사)
// 지도 위의 행사와 가 볼 곳 마크. 무엇을 세울지는 부르는 쪽이 정하고, 여기서는 자리를 잡고 겹친 것을 숨긴다.
import * as THREE from 'three';
import { boxOf } from '../../../game-mode/src/landscape.js';
import { placeHeights } from './place-heights.js';

// 핀 하나의 폭과 높이, 이름이 핀 오른쪽에 놓이는 자리(px). explore.css 의 .sign 과 같은 값이다.
const pin = { wide: 30, tall: 38 }, name = { from: 19, top: 34, tall: 20 };
// 보이던 것은 조금 더 겹쳐야 숨기고, 숨은 것은 조금 더 벌어져야 보인다. 경계에서 깜박이지 않는다.
const slack = 5, finger = 7;

/** 앞에 있는 것부터 자리를 주고, 먼저 놓인 것과 겹치면 숨긴다. `signs` 의 x·y 는 핀 끝이 가리키는 자리다. */
export function settleSigns(signs, width) {
  const over = (a, b, left, right, up, down) => a.x + left < b.x + pin.wide / 2 && a.x + right > b.x - pin.wide / 2 && a.y + up < b.y && a.y + down > b.y - pin.tall;
  for (let i = 0; i < signs.length; i++) {
    const sign = signs[i], room = sign.open ? -slack : slack, half = pin.wide / 2 + room;
    let open = sign.inside;
    for (let j = 0; open && j < i; j++) if (signs[j].open && over(sign, signs[j], -half, half, -pin.tall - room, room)) open = false;
    sign.open = open;
    if (!open) sign.named = false;
  }
  for (let i = 0; i < signs.length; i++) {
    const sign = signs[i];
    if (!sign.open) continue;
    const room = sign.named ? -slack : slack, right = name.from + sign.wide + room;
    let named = sign.on || sign.x + right < width;
    for (let j = 0; named && !sign.on && j < signs.length; j++) {
      const other = signs[j];
      if (j === i || !other.open) continue;
      if (over(sign, other, name.from - room, right, -name.top - room, name.tall - name.top + room)) named = false;
      else if (j < i && other.named && sign.x + right > other.x + name.from && sign.x + name.from - room < other.x + name.from + other.wide && Math.abs(sign.y - other.y) < name.tall + room) named = false;
    }
    sign.named = named;
  }
}

/** `changed()` 는 지도를 다시 그리게 한다. */
export function makeSigns(stage, world, changed) {
  const layer = document.createElement('div'), shown = new Map(), heights = placeHeights(world.ground, world.stands);
  const matrix = new THREE.Matrix4(), last = new THREE.Matrix4(), at = new THREE.Vector3();
  let signs = [], width = 0, height = 0, stale = false;
  layer.className = 'map-markers map-signs'; layer.setAttribute('aria-hidden', 'true'); stage.append(layer);
  const sized = new ResizeObserver(() => { width = stage.clientWidth; height = stage.clientHeight; stale = true; });
  sized.observe(stage);

  function build() {
    const mark = document.createElement('div'), count = document.createElement('b'), label = document.createElement('span');
    mark.innerHTML = '<svg viewBox="0 0 30 38"><path d="M15 37 8.9 27.7a14 14 0 1 1 12.2 0z"/><path transform="translate(5.4 5.1) scale(.8)"/></svg>'; mark.append(count, label); mark.hidden = true;
    return { mark, path: mark.querySelector('path[transform]'), count, label, open: false, named: false };
  }
  return {
    /** 앞에 있을수록 먼저 자리를 받는다. `{ id, tone, icon, count, name, point, on, press }` 의 목록이다. */
    set(next) {
      const kept = new Set(next.map(({ id }) => id));
      for (const [id, sign] of shown) if (!kept.has(id)) { sign.mark.remove(); shown.delete(id); }
      signs = next.map(item => {
        let sign = shown.get(item.id);
        if (!sign) { shown.set(item.id, sign = build()); layer.append(sign.mark); }
        Object.assign(sign, item);
        sign.mark.className = `sign ${item.tone}${item.on ? ' on' : ''}`;
        sign.path.setAttribute('d', item.icon);
        sign.count.textContent = item.count > 1 ? item.count : '';
        if (sign.label.textContent !== item.name) { sign.label.textContent = item.name; sign.wide = 0; }
        return sign;
      });
      heights.set(signs);
      // 이름의 폭은 목록이 바뀔 때만 한꺼번에 잰다.
      const fresh = signs.filter(({ wide }) => !wide);
      for (const { mark } of fresh) mark.hidden = false;
      for (const sign of fresh) sign.wide = sign.label.offsetWidth;
      for (const { mark, open } of fresh) mark.hidden = !open;
      stale = true; changed();
    },
    /** 그사이 조각이 선 자리의 높이를 바로잡는다. */
    settle(raised) { heights.settle((sign, rise) => { stale = true; raised(sign, rise); }); },
    draw(camera, near) {
      if (!signs.length) return;
      matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      if (!stale && matrix.equals(last)) return;
      last.copy(matrix); stale = false;
      for (const sign of signs) {
        at.set(sign.point[0], sign.baseY, sign.point[1]).applyMatrix4(matrix);
        sign.x = (at.x + 1) * width / 2; sign.y = (1 - at.y) * height / 2;
        sign.inside = Math.abs(at.z) < 1 && sign.x > 0 && sign.x < width && sign.y > pin.tall && sign.y < height &&
          !(near && Math.abs(Math.hypot(camera.position.x - sign.point[0], camera.position.z - sign.point[1]) - 430) > 370);
      }
      settleSigns(signs, width);
      for (const { mark, x, y, open, named } of signs) {
        if (mark.hidden === open) mark.hidden = !open;
        if (!open) continue;
        mark.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
        mark.toggleAttribute('data-named', named);
      }
    },
    /** 화면의 그 자리에 있는 마크를 누른다. */
    press(x, y) {
      let best, distance = Infinity;
      for (const sign of signs) {
        if (!sign.open) continue;
        const { left, right, top, bottom } = boxOf(sign.mark.firstElementChild);
        if (x < left - finger || x > right + finger || y < top - finger || y > bottom + finger) continue;
        const away = Math.hypot(x - (left + right) / 2, y - (top + bottom) / 2);
        if (away < distance) [best, distance] = [sign, away];
      }
      best?.press();
      return Boolean(best);
    },
    dispose() { sized.disconnect(); layer.remove(); shown.clear(); signs = []; },
  };
}
