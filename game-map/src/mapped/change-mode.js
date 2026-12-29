// 정본: [탐색과 전투 전환](../../../design/UI-CANON.md#화면-배치)
// 탐색과 전투는 서로 바로 바꾸지 않는다. 모드에 들어가는 길은 첫 화면에서 누른 단추(`accept`) 하나고, 나오는 길은 첫 화면으로 가는 `returnToBoot` 하나다.
import { firstScreen } from '../shared/entry-pass.js';
import { homeScreen } from './home-screen.js';
import { readyLine } from './ready-line.js';
import { modeHistory, recordMode, takeHomePlace } from './mode-history.js';
import { reopensFor } from './one-mode.js';
import { reloadInFront, shouldReload, tellFailure } from './open-failure.js';

const never = () => new Promise(() => {});
/** 화면이 바뀌는 동안 탐색과 전투의 소리를 넘긴다. */
function mixModes(mode, next, seconds) {
  mode.mix(next, seconds);
  dispatchEvent(new CustomEvent('lq:mode-sound', { detail: { next, seconds } }));
}
/** 첫 화면으로 나간다고 알린다. 첫 화면에는 재생기가 보이지 않으므로 듣던 곡도 여기서 멈춘다(ui/music-player.js). */
const leaveMusic = () => { dispatchEvent(new Event('lq:home')); };

/** 첫 화면에서 고른 모드로 들어가고 첫 화면으로 나온다. 지금 전투 중인지, 바꾸는 중인지와 첫 화면이 지도를 여는 약속을 혼자 들고 있다.
 * `map` 은 지도, `plan` 은 작전 화면, `field` 는 전투를 세우는 일, `address(전투, 가운데, 시각도)` 는 바꾼 뒤의 주소다. 페이지를 새로 열 때는 보던 시각도 적는다.
 * `intro` 는 출격하기를 누른 뒤의 로딩 화면(battle/opening)이다.
 * page 는 화면이 맡는 일이다. leaving: 바꾸기 앞서 일반모드가 하던 일을 끝낸다 / rested: 바꾸기가 끝나고 더 적용할 주소가 없다 / controls: 지도 단추 / say: 상태 줄 / fold: 장소 판 닫기 / prefetch: 전투 스크립트 받기 / flatOpened: 2D 주소의 두 지도를 다 여는 때 / prepareEntry: 첫 화면의 준비 / home: 지도 주소로 연 페이지에 첫 화면의 메뉴를 숨긴 채 붙인다. 다른 도시면 없다 / aside: 무장고를 보고 2D 지도로 돌아왔을 때 화면을 맞춘다 / boarding·boarded: 여는 중에 고른 투입의 처음과 끝. 그동안 탐색에서 볼 조각을 기다리지 않는다 */
export function modeChanger({ battle, boot, map, plan, field, fade, intro, apart, day, host, cover, address, page }) {
  // `choosing` 은 첫 화면에서 누른 단추의 일이 끝날 때까지, `switching` 은 화면이 바뀌는 동안이다.
  let choosing = false, switching = false, outdated = false, opening, picked = 0;
  const home = homeScreen({ map, fade, day, prepareEntry: page.prepareEntry });
  const visits = modeHistory(() => switching || plan.open || map.loading === '3d', restore, error => console.error(error), () => { intro?.drop(); page.rested?.(); });
  /** 그 주소가 첫 화면인지. 첫 화면으로 연 페이지에서는 구역만 적힌 주소도 첫 화면이다. */
  const opened = Boolean(boot), homeward = to => firstScreen(location.pathname, to) || opened && !to.has('city') && !to.has('battle');
  /** 첫 화면의 메뉴. 지도 주소로 연 페이지에는 세워 둔 지도가 있을 때만 붙인다. */
  const menu = () => boot ??= home.ready ? page.home?.() : undefined;
  const looking = () => map.coords(map.renderer?.looking?.());
  const record = (to, operation) => { if (!visits.moved) recordMode(location.pathname + to, operation); };

  /** 여는 중인 지도를 기다린다. 데스크톱의 2D 주소는 3D 지도를 먼저 세워 두고 2D를 열어 둘 다 기다린다. 지도를 열지 못했거나 그 사이 다른 것을 골랐으면 `false` 다. */
  async function mapOpened() {
    const turn = picked;
    await page.flatOpened?.();
    return await map.finished() && turn === picked && !visits.pending;
  }
  /** 받지 못한 모듈은 이 페이지에서 다시 받지 않는다. 고른 작전을 들고 새로 연다. 터치 기기는 전투를 준비하다 닫힌 탭도 새로 연다. 메뉴만 띄운 첫 화면은 새 판이 나왔어도 세워 둔 지도와 전투로 잇는다. */
  const mustReopen = () => reopensFor({ touch: apart, next: true, tiled: Boolean(map.renderer?.tiled), broken: field.broken, closed: field.guard.closed, outdated: outdated && !home.resting });

  /** 막이 가장 밝을 때 전투로 바꾸는 일. 한 장에 몰리지 않게 단계마다 쉰다. */
  function* beginBattle(operation, nextAddress) {
    map.commit();
    battle = true;
    boot.leave(); home.over();
    page.fold();
    const { mode } = map.renderer;
    yield;
    mode.setBattle(true);
    yield;
    mode.beginBattle();
    host.dataset.mode = '3d';
    page.controls('3d');
    record(nextAddress, { ...operation, fresh: false });
  }
  /** 첫 화면이 덮은 전투를 끝낸다. 전투를 끄는 곳은 여기 하나고, 나갈 때마다 `setBattle(false)` 를 한 번 부른다. 쉬지 않고 끝내므로 탐색은 한 장도 그리지 않는다. */
  function endBattle() {
    const { mode } = map.renderer;
    mixModes(mode, false, .3);
    map.commit();
    battle = false;
    field.drop();
    page.fold();
    mode.setBattle(false);
    host.dataset.mode = '3d';
    page.controls('3d');
  }

  /** 첫 화면에서 고른 작전으로 전투에 들어간다. */
  async function enter(operation) {
    if (!fade || battle || switching || !boot.onScreen) return;
    if (!map.loading) { await turn(operation); return; }
    // 끊긴 지도를 다시 여는 중에 고른 투입은 전투를 다 세울 때까지 로딩 막을 덮는다.
    const shade = cover(); page.boarding?.(operation);
    try {
      if (await mapOpened() && !switching && boot.onScreen) await turn(operation, shade);
    } finally { await page.boarded?.(); shade?.close(); }
  }
  async function turn(operation, shade) {
    page.leaving();
    switching = true;
    const control = document.querySelector('[data-entry=battle]'), source = map.renderer;
    control.setAttribute('aria-busy', 'true');
    if (!home.resting) boot.descending(true);
    performance.mark('모드 전환 누름');
    const progress = readyLine(control);
    try {
      progress(.12);
      const center = plan.placeOf(operation, await plan.index());
      if (mustReopen()) {
        record(address(true, center, true), operation);
        reloadInFront();
        await never();
      }
      if (!map.renderer?.tiled) {
        await map.choose('3d', Boolean(map.renderer), center);
        if (!map.renderer?.tiled) throw new Error('3D 지도를 열지 못했습니다.');
      }
      const { mode } = map.renderer, nextAddress = address(true, center);
      await field.raise(mode, { at: map.frame().point(center[1], center[0]), progress, operation, record() { record(nextAddress, operation); } });
      shade?.close();
      await fade(() => home.resting ? home.picture() : source?.snapshot() ?? home.picture(), false, seconds => mixModes(mode, true, seconds),
        () => beginBattle(operation, nextAddress), true, home.resting);
    } catch (error) {
      field.broke();
      map.renderer?.mode?.hideMap?.(false);
      const back = map.rollback();
      if (back) page.controls(back);
      boot.descending(false);
      boot.failed();
      console.error(error);
      tellFailure('battle_failed');
    } finally {
      progress(0);
      control.removeAttribute('aria-busy');
      switching = false; field.over();
      visits.resume();
    }
  }

  /** 첫 화면 위에 작전 화면을 열고, 고른 작전이 있으면 투입한다. */
  async function deploy() {
    plan.begin(); intro?.wake();
    home.hush();
    page.prefetch();
    try {
      const operation = await plan.choose({
        center: () => undefined, cancelled: () => visits.pending, cover,
        immediate: () => Boolean(mustReopen() || intro?.ready),
        launch: () => mustReopen() || intro?.begin(), // 페이지를 새로 열면 그 페이지의 로딩이 대신한다.
        map: { renderer: () => map.renderer, stage: () => map.views().map(({ renderer }) => renderer?.mode).find(mode => mode?.previewOperation), standing: () => opening, tiled: () => map.renderer?.tiled ? undefined : map.choose('3d', Boolean(map.renderer), looking()) },
      });
      if (operation && !visits.pending) {
        await opening;
        if (!visits.pending) await enter(operation);
      }
    } catch (error) {
      if (shouldReload(error)) {
        console.warn(error);
        reloadInFront();
        await never();
      }
      page.say('작전 지도를 열 수 없습니다.');
      console.error(error);
    } finally {
      plan.end(map.views());
      if (!visits.pending) intro?.drop(); // 투입하지 못했으면 남아 있다. 뒤로 갔으면 그 화면이 설 때까지 덮는다.
      const back = map.setAside();
      if (back) page.aside(back);
      home.soar(boot); visits.resume();
    }
  }

  /** 단추를 들을 수 없는 때다. 첫 화면이 떠 있지 않거나, 준비 중이거나, 이미 바꾸고 있다. */
  const closed = () => switching || plan.open || !boot?.onScreen || boot.loading;
  /** 첫 화면에서 누른 단추의 모드(`battle`·`explore`)로 들어간다. 먼저 누른 것이 끝날 때까지 다른 단추를 듣지 않는다. 지도를 기다리는 동안에도 같다. 듣지 않은 누름은 나중에 실행하지 않는다. */
  async function accept(next) {
    if (boot) boot.choice = undefined;
    if (choosing || closed()) return;
    choosing = true;
    try {
      if (next === 'battle') await deploy();
      else if (next === 'explore') await explore();
    } finally { choosing = false; }
  }
  /** 첫 화면 뒤의 지도로 둘러보기를 시작한다. 여는 중인 지도는 다 열릴 때까지 기다린다. */
  async function explore() {
    if (map.loading && !await mapOpened() || closed()) return;
    plan.release();
    switching = true;
    if (!home.resting) boot.descending(true);
    try {
      if (home.resting) await home.lookAround(boot);
      else if (map.renderer?.flyingOver) await map.renderer.leaveFlight();
      else await map.choose('3d');
      record(address(false, looking()));
      boot.leave();
    } catch (error) {
      boot.descending(false);
      map.renderer?.resumeFlight?.();
      console.error(error);
    } finally {
      switching = false;
      visits.resume();
    }
  }
  /** 첫 화면으로 돌아간다. 전투에서는 탐색을 거치지 않고, 새 판이 나왔어도 페이지를 새로 열지 않는다. */
  async function returnToBoot() {
    if (home.resting || battle && map.loading && !await mapOpened() || visits.pending) return;
    await home.open(boot, () => { if (battle) endBattle(); });
  }
  /** 뒤로 가기와 앞으로 가기가 고른 주소를 따른다. 같은 모드의 주소면 그 지도를 열고, 나머지는 모두 첫 화면이다. 다른 모드의 주소는 첫 화면의 주소로 바꿔 끼운다. */
  async function restore(to) {
    const view = to.get('view');
    if (!homeward(to)) {
      if (!boot?.onScreen && to.has('battle') === battle) {
        page.leaving();
        if (view === '3d' || view === '2d' && !battle) await map.choose(view);
        return;
      }
      takeHomePlace();
    }
    if (boot?.onScreen && !battle) return;
    leaveMusic();
    // 다른 도시의 지도로 연 페이지에는 첫 화면이 없다. 새로 여는 동안 로딩 막으로 덮는다.
    if (!menu()) {
      cover?.();
      if (battle) field.drop();
      battle = false;
      reloadInFront();
      return;
    }
    page.leaving();
    await (opening = returnToBoot());
  }

  return {
    visits, accept,
    get battle() { return battle; },
    get switching() { return switching; },
    /** 앱을 켜 둔 사이 새 판이 나왔다. 다음에 모드에 들어갈 때 새로 연다. */
    outdate() { outdated = true; },
    /** 탐색의 지도 단추. 첫 화면과 모드가 바뀌는 동안에는 듣지 않고, 전투에서는 열지 못한 3D 지도를 다시 여는 것만 듣는다. */
    look(view) {
      if (switching || boot?.onScreen || battle && view !== '3d') return undefined;
      return map.choose(view);
    },
    /** 다른 동네를 골랐다. 지도가 열리기를 기다리던 전환은 그만둔다. */
    dismiss() { picked++; },
    /** 첫 화면 뒤에서 서울 비행을 연다. */
    begin() { opening = map.choose('3d'); },
    /** 탐색과 전투에서 첫 화면으로 나간다. `to` 가 `home` 이 아니면 듣지 않는다. 모드가 바뀌는 중이거나 3D 지도를 여는 중이면 끝난 뒤에 나간다.
     * `panel` 은 전투의 결산 판이다. over(): 화면이 바뀌기 앞서 판을 닫는다 / failed(): 나가지 못해 판을 돌려준다 */
    async leave(to, panel = {}) {
      if (to !== 'home') return panel.failed?.();
      if (battle && map.loading && !await mapOpened()) return panel.failed?.();
      if (switching) return visits.after(() => { this.leave(to, panel); });
      if (boot?.onScreen) return panel.failed?.();
      leaveMusic();
      panel.over?.();
      takeHomePlace();
      return visits.visit(new URLSearchParams());
    },
    /** `failed()` 는 재출격하지 못했을 때 결산 판을 돌려주는 일이다. */
    async resortie(operation, failed) {
      if (!battle || switching || map.loading) return failed();
      switching = true;
      const over = cover();
      let missed = false;
      try { await map.renderer.mode.resortie(operation, over); } catch (error) { console.error(error); missed = true; } finally { over?.close(); switching = false; visits.resume(); }
      // 전투가 다시 켜진 뒤에 결산 판을 돌려준다.
      if (missed) failed();
    },
  };
}
