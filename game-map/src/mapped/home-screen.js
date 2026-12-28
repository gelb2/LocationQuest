// 정본: [서비스 화면](../../../design/UI-CANON.md#서비스-화면)
import { readyLine } from './ready-line.js';

/** 탐색과 전투에서 첫 화면으로 돌아가고, 거기서 다시 탐색으로 간다. `prepareEntry` 는 서울 비행을 새로 준비하는 일이다. */
export function homeScreen({ map, fade, day, prepareEntry }) {
  // 메뉴만 띄운 동안 세워 둔 지도의 모드. 그 지도가 끊겨 새로 만들면 더는 세워 둔 지도가 아니다.
  let held;
  /** 전투까지 준비해 세워 둔 3D 지도의 모드. 3D 지도를 여는 중이거나 휴대폰의 2D 지도면 없다. 데스크톱이 2D 지도를 여는 동안에는 뒤에 서 있다. */
  const standing = () => fade && map.loading !== '3d' ? map.views().map(({ renderer }) => renderer?.mode).find(mode => mode?.battleReady) : undefined;
  /** 서 있는 3D 지도와 전투를 그대로 두고 메뉴만 띄운다. 로딩 막이 없고, 새로 받거나 짓거나 엮는 것도 없다. 세워 둔 지도가 없으면 `false` 다. */
  async function rest(boot, endBattle) {
    const mode = standing();
    if (!mode) return false;
    mode.rest(true);
    boot.rest();
    held = mode;
    // 2D 지도 뒤에 세워 둔 3D 지도를 꺼낸다. 여는 중이던 2D 지도는 거둔다.
    if (map.renderer?.mode !== mode) await map.choose('3d');
    endBattle();
    soar(boot);
    return true;
  }
  /** 세워 둔 지도 위에 메뉴만 띄운 동안이다. */
  const resting = () => held !== undefined && map.renderer?.mode === held;
  /** 메뉴 뒤에서 세워 둔 지도를 천천히 훑는다. 전투로 갔으면 하는 일이 없다. 첫 그림이 나올 때까지는 배경 그림을 두고, 보일 수 없으면 그 그림으로 남는다. */
  async function soar(boot) {
    const mode = held;
    if (!resting() || boot.still) return;
    try {
      if (await mode.soar() && held === mode && boot.onScreen) boot.live();
    } catch (error) { console.error(error); }
  }
  /** 로딩 막을 덮고 3D 지도와 비행을 새로 준비한다. */
  async function fly(boot, endBattle) {
    boot.returning();
    try {
      endBattle();
      if (!map.renderer || map.mode === '2d') await map.choose('3d');
      if (!boot.loading || boot.error) return;
      await map.renderer.enterFlight();
      await prepareEntry(map.renderer, map.signal);
      await boot.ready(map.renderer);
    } catch (error) {
      boot.failed();
      console.error(error);
    }
  }
  return {
    get resting() { return resting(); },
    /** 메뉴만 띄울 수 있는지. */
    get ready() { return Boolean(standing()); },
    /** 메뉴에서 전투로 갔다. */
    over() { held = undefined; },
    /** 메뉴 뒤의 그림을 준비하던 일을 그만두거나(`hush`), 투입하지 않고 돌아왔을 때 이어서 보인다(`soar`). */
    hush() { held?.hush(); },
    soar,
    /** 배경 그림. 동작 줄이기를 켠 화면이 바뀌기 앞의 모습으로 쓴다. */
    picture: () => document.getElementById('boot-poster').querySelector('img'),
    /** 첫 화면을 띄운다. `endBattle()` 은 전투 중이면 그 전투를 끝낸다. */
    async open(boot, endBattle) { if (!await rest(boot, endBattle)) await fly(boot, endBattle); },
    /** 세워 둔 지도의 탐색으로 간다. 준비 없이 끝낸 전투에서 왔으면 탐색의 첫 그림을 준비한 뒤에 바꾼다. 준비하지 못하면 투입하려고 덮은 것을 걷어, 첫 화면 뒤의 지도가 가려진 채 남지 않게 한다. */
    async lookAround(boot) {
      const { mode } = map.renderer, link = document.querySelector('[data-entry=explore]'), progress = readyLine(link);
      link.setAttribute('aria-busy', 'true');
      try {
        progress(.12);
        await mode.stageExplore(progress);
        await fade(this.picture, day.night, () => {}, () => { mode.rest(false); boot.leave(); held = undefined; }, false, true);
      } catch (error) {
        mode.hideMap?.(false);
        throw error;
      } finally {
        progress(0);
        link.removeAttribute('aria-busy');
      }
    },
  };
}
