// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// page.evaluate로 보내므로 필요한 함수는 이 안에 둔다. 화면을 읽거나 그래픽 작업을 기다리지 않는다.
export function watchSurface(page = window) {
  const b = page.__battle, { world, view, renderer, field } = b;
  const counts = () => ({ checked: 0, missing: 0, unknown: 0 });
  const surface = page.lapTrail.surface = { under: counts(), near: counts() };
  let lastFrame, far, ray;

  function observe(stats, key, now) {
    // null은 측정 실패, 빈 문자열은 모든 검사 위치에서 지면이 표시된 경우다.
    if (key === null) stats.unknown++;
    else stats.checked++;
    if (!key) {
      delete stats.current;
      return;
    }
    stats.missing++;
    if (stats.current?.id !== key) {
      stats.current = { id: key, since: now, metres: Math.round(field.stats.driven), frames: 0 };
    }
    const current = stats.current;
    current.frames++;
    current.ms = Math.round(now - current.since);
    if (!stats.longest || current.ms > stats.longest.ms) stats.longest = current;
  }

  // far-ground.js 의 farBuilt와 같은 5×5 좌표. 원경의 인스턴스가 실제로
  // 이 점에 있는지는 따지지 않는다. 조각의 표시 상태와 원경 가림만 본다.
  function missing(x, z, uniforms) {
    const id = world.frame.at(x, z), tile = field.tiles.get(id);
    if (!tile?.planned || !tile.group.visible) return id;
    if (uniforms === null) return null;
    if (!uniforms) return '';
    const aim = uniforms.farAim.value, size = uniforms.farCellSize.value, corner = uniforms.farCellCorner.value, ring = uniforms.standRing?.value;
    const distance = Math.hypot(x - aim.x, z - aim.y);
    if (distance > uniforms.farOuter.value) return '';
    const i = Math.floor((x - corner.x) / size), j = Math.floor((z - corner.y) / size);
    // 땅에서는 카메라 둘레의 원 안이 조각의 자리다(stand-ring.js).
    if ((ring?.y ? Math.hypot(x - ring.x, z - ring.z) >= ring.y : distance >= uniforms.farInner.value) || i < 0 || i > 4 || j < 0 || j > 4) return id;
    return uniforms.farCells.value & (1 << (j * 5 + i)) ? '' : id;
  }

  page.lapSurface = now => {
    const frame = renderer.info.render.frame;
    if (frame === lastFrame) return;
    lastFrame = frame;
    const { camera } = b, { x, y, z } = view.tank;
    if (!far?.parent?.parent) far = world.scene.getObjectByName('Far buildings');
    let uniforms;
    if (far?.visible && far.parent.visible) {
      const u = renderer.properties.get(far.material).uniforms;
      uniforms = u?.farCells && u.farCellSize?.value > 0 && u.farCellCorner?.value &&
        u.farAim?.value && u.farOuter && u.farInner ? u : null;
    }
    observe(surface.under, missing(x, z, uniforms), now);
    const eye = camera.position;
    ray ??= eye.clone();
    let sample = null, unknown = false;
    for (let i = -2; i <= 2 && !sample; i++) for (let j = -2; j <= 2 && !sample; j++) {
      ray.set(i * .42, j * .42, .5).unproject(camera).sub(eye);
      if (ray.y >= 0 || eye.y < y) continue;
      ray.multiplyScalar((y - eye.y) / ray.y).add(eye);
      if ((ray.x - x) ** 2 + (ray.z - z) ** 2 > 320 ** 2) continue;
      sample = missing(ray.x, ray.z, uniforms);
      if (sample === null) unknown = true;
    }
    observe(surface.near, sample || (unknown ? null : sample), now);
  };
}
