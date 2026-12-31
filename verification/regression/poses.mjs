// 정본 [시각과 빛](../../design/LIGHTING-EFFECTS-CANON.md#네-가지-시각의-빛)
// 실제 조작을 다 기록한 뒤 별도 시점에서만 지도의 기존 측정 기능을 쓴다.
export const lights = { noon: 720, sunset: 1150, night: 1320, repeat: 720 };

function frame(minute) {
  const [x, , z] = window.__point(37.561317247831255, 126.97005521415448);
  const target = [x + 1.78316454955963, 33.2, z + 1.47176634816992];
  const distance = 129.68556845647723, pitch = .9672538320428947, yaw = 1.2549758093573156;
  const horizontal = distance * Math.cos(pitch);
  const offset = [Math.sin(yaw) * horizontal, distance * Math.sin(pitch), Math.cos(yaw) * horizontal];
  window.__look({ close: true, target, offset, zoom: 1 });
  window.__clock({ day: 225, minute });
  return { target, offset, day: 225, minute };
}

async function settled() {
  const start = performance.now();
  let key, since = start, stable = 0;
  for (;;) {
    await new Promise(requestAnimationFrame);
    const now = performance.now();
    if (now - start > 25000) throw Error('지도 조각 준비 시간 초과');
    const v = window.__view();
    const id = v.tiles && v.tiles === v.built && !document.hidden &&
      JSON.stringify([Object.keys(v.held ?? {}).sort(), v.built, v.propBytes, v.zoom,
        ...v.position.map(n => n.toFixed(3)), ...v.target.map(n => n.toFixed(3))]);
    if (!id || id !== key) {
      key = id;
      stable = 0;
      since = now;
    } else if (++stable >= 90 && now - since >= 2000) {
      return { elapsed: now - start, stable, tiles: Object.keys(v.held ?? {}).sort(), built: v.built };
    }
  }
}

export async function fixedMap(page, touch, checkpoint, result) {
  await page.locator('#boot [data-entry=explore]')[touch ? 'tap' : 'click']({ timeout: 15000 });
  await page.waitForFunction(() => document.querySelector('#scene')?.dataset.mode === '3d' &&
    document.querySelector('#overlay[hidden]') && !document.body.hasAttribute('data-boot') && window.__look &&
    window.__view && window.__clock && window.__point, null, { timeout: 60000 });
  // 첫 이동에서 상세 지면이 도착하면 카메라 높이가 바뀐다. 조각을 받은 뒤 같은 위치를 다시 지정한다.
  await page.evaluate(frame, lights.noon);
  await page.evaluate(settled);
  for (const [name, minute] of Object.entries(lights)) {
    const pose = await page.evaluate(frame, minute);
    const state = await page.evaluate(settled);
    result[name] = { pose, state };
    await checkpoint(name);
  }
}
