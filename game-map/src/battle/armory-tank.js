// 정본: [무장고](../../../design/BATTLE-CANON.md#무장고)
// 무장고를 연 동안의 전차: 관절의 대기 연출과 고른 자리의 고리. 닫을 때 관절·고리·붉은 광학부·가린 것을 열기 전으로 돌린다.

const joint = (object, axis, low, high, speed) => ({ object, axis, low, high, speed, home: 0, to: 0, wait: 0 });

export function armoryTank({ turret, gun, modules, hardpoints, highlight, glow, hidden }) {
  // 관절마다 임의의 각도를 골라 천천히 옮긴다. 각도는 라디안, 속도는 초당 라디안이다.
  const joints = [joint(turret, 'y', -.9, .9, .24), joint(gun, 'x', -.21, .03, .08)];
  // 부포는 연 동안에도 늘 수 있어 끼울 때마다 새 문의 관절을 더한다.
  function collect() {
    for (const { userData: { head } } of modules) {
      if (!head || joints.some(each => each.object === head)) continue;
      const added = [joint(head, 'y', -1.4, 1.4, .5), joint(head, 'x', -.26, .08, .2)];
      for (const each of added) each.home = head.rotation[each.axis];
      joints.push(...added);
    }
  }
  function drift(dt) {
    for (const each of joints) {
      each.wait -= dt;
      if (each.wait <= 0) { each.to = each.low + Math.random() * (each.high - each.low); each.wait = 2.5 + Math.random() * 3.5; }
      const gap = each.to - each.object.rotation[each.axis], step = each.speed * dt;
      each.object.rotation[each.axis] += Math.max(-step, Math.min(step, gap * Math.min(1, dt * 3)));
    }
  }

  // 열기 전 값.
  const saved = { emissive: 0, opacity: 0, light: 0 };
  const rings = hardpoints.map(point => ({ point, visible: false, material: null, size: 1 })), shown = hidden.map(object => ({ object, visible: true }));
  return {
    collect, drift,
    /** 고른 자리의 고리만 켠다. `on` 이 거짓이면 모두 끈다. */
    mark(slot, on) {
      for (const point of hardpoints) {
        point.ring.visible = on && point.id === slot;
        if (point.ring.visible) { point.ring.material = highlight; point.ring.scale.setScalar(1.5); }
      }
    },
    keep() {
      saved.emissive = glow.lens.emissiveIntensity; saved.opacity = glow.halo.material.opacity; saved.light = glow.light.intensity;
      for (const each of joints) { each.home = each.object.rotation[each.axis]; each.wait = 0; }
      for (const each of rings) { each.visible = each.point.ring.visible; each.material = each.point.ring.material; each.size = each.point.ring.scale.x; }
      for (const each of shown) { each.visible = each.object.visible; each.object.visible = false; }
    },
    restore() {
      for (const each of joints) each.object.rotation[each.axis] = each.home;
      for (const each of rings) { each.point.ring.visible = each.visible; each.point.ring.material = each.material; each.point.ring.scale.setScalar(each.size); }
      for (const each of shown) each.object.visible = each.visible;
      glow.lens.emissiveIntensity = saved.emissive; glow.halo.material.opacity = saved.opacity; glow.light.intensity = saved.light;
    },
  };
}
