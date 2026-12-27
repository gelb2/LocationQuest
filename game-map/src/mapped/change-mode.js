// 정본: [탐색과 전투 전환](../../../design/UI-CANON.md#화면-배치)
import { firstScreen } from '../boot.js';
import { homeScreen } from './home-screen.js';
import { readyLine } from './ready-line.js';
import { say } from '../shared/copy/index.js';
import { readCenter } from './mode-address.js';
import { modeHistory, recordMode } from './mode-history.js';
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
/** 전투의 칸을 첫 화면의 주소로 바꿔 끼운다. 남기면 뒤로 갈 때 전투가 다시 시작된다. */
function takeHomePlace() {
  history.replaceState(null, '', firstScreen(location.pathname, new URLSearchParams()) ? location.pathname : '/game-map/home.html');
}

/** 뒤로 가기로 온 탐색은 비행이 고른 모서리가 아니라 주소의 `at` 에 내려앉는다. */
function keptPlace(map) {
  const at = readCenter(new URLSearchParams(location.search).get('at'));
  return at && map.frame().point(at[1], at[0]);
}

/** 모드를 바꾼다. 지금 전투 중인지, 바꾸는 중인지와 첫 화면이 지도를 여는 약속을 혼자 들고 있다.
 * `map` 은 지도, `plan` 은 작전 화면, `field` 는 전투를 세우는 일, `address(전투, 가운데, 시각도)` 는 바꾼 뒤의 주소다. 페이지를 새로 열 때는 보던 시각도 적는다.
 * `intro` 는 출격하기를 누른 뒤의 로딩 화면(battle/opening)이다.
 * page 는 화면이 맡는 일이다. leaving: 바꾸기 앞서 일반모드가 하던 일을 끝낸다 / rested: 바꾸기가 끝나고 더 적용할 주소가 없다 / controls: 지도 단추 / say: 상태 줄 / stopped: 투입하지 못했음을 알리고 다시 열 단추를 내는 판 / fold: 장소 판 닫기 / prefetch: 전투 스크립트 받기 / flatOpened: 2D 주소의 두 지도를 다 여는 때 / prepareEntry: 첫 화면의 준비 / home: 지도 주소로 연 페이지에 첫 화면의 메뉴를 숨긴 채 붙인다. 다른 도시면 없다 / aside: 무장고를 보고 2D 지도로 돌아왔을 때 화면을 맞춘다 / boarding·boarded: 여는 중에 고른 투입의 처음과 끝. 그동안 탐색에서 볼 조각을 기다리지 않는다 */
export function modeChanger({ battle, boot, map, plan, field, fade, intro, apart, day, button, host, cover, address, page }) {
  let switching = false, outdated = false, opening, picked = 0, going = battle;
  const home = homeScreen({ map, fade, day, prepareEntry: page.prepareEntry });
  const visits = modeHistory(() => switching || plan.open || map.loading === '3d', restore, error => console.error(error), () => { intro?.drop(); page.rested?.(); });
  /** 그 주소가 첫 화면인지. 첫 화면으로 연 페이지에서는 구역만 적힌 주소도 첫 화면이다. */
  const opened = Boolean(boot), homeward = to => firstScreen(location.pathname, to) || opened && !to.has('city') && !to.has('battle');
  /** 첫 화면의 메뉴. 지도 주소로 연 페이지에는 세워 둔 지도가 있을 때만 붙인다. */
  const menu = () => boot ??= home.ready ? page.home?.() : undefined;
  const looking = () => map.coords(map.renderer?.looking?.());
  const record = (next, to, operation) => recordMode(next, location.pathname + to, { home: firstScreen(location.pathname, new URLSearchParams(location.search)), operation });

  /** 여는 중인 지도를 기다린다. 데스크톱의 2D 주소는 3D 지도를 먼저 세워 두고 2D를 열어 둘 다 기다린다. 지도를 열지 못했거나 그 사이 다른 것을 골랐으면 `false` 다. */
  async function mapOpened() {
    const turn = picked;
    await page.flatOpened?.();
    return await map.finished() && turn === picked && !visits.pending;
  }
  /** 받지 못한 모듈은 이 페이지에서 다시 받지 않는다. 고른 작전을 들고 새로 연다. 터치 기기는 전투를 준비하다 닫힌 탭도 새로 연다. 메뉴만 띄운 첫 화면은 새 판이 나왔어도 세워 둔 지도와 전투로 잇는다. */
  const mustReopen = next => reopensFor({ touch: apart, next, tiled: Boolean(map.renderer?.tiled), broken: field.broken, closed: field.guard.closed, outdated: outdated && !home.resting });
  function reopens(next, fromHistory, operation, center) {
    if (!mustReopen(next)) return false;
    // 나온 전투의 자리를 남기면 다음에 열 때 전투로 끌려간다.
    if (!next) field.drop();
    if (!fromHistory && !visits.moved) record(next, address(next, center, true), operation);
    reloadInFront();
    return true;
  }
  /** 막이 가장 밝을 때 화면을 바꾸는 일. 한 장에 몰리지 않게 단계마다 쉰다. */
  function* swap(next, { fromHistory, fromBoot, operation, nextAddress }) {
    map.commit();
    battle = next;
    if (!next) field.drop();
    if (fromBoot) { boot.leave(); home.over(); }
    page.fold();
    const { mode } = map.renderer;
    if (next) yield;
    mode.setBattle(next);
    if (next) { yield; mode.beginBattle(); }
    host.dataset.mode = '3d';
    page.controls('3d');
    if (!fromHistory && !visits.moved) record(next, nextAddress, operation && { ...operation, fresh: false });
  }
  async function change(next, ...how) {
    if (!fade || next === battle) return;
    if (switching) return visits.after(() => { change(next, ...how); });
    if (!map.loading) return turn(next, undefined, ...how);
    // 지도를 여는 중에 누른 투입은 전투를 다 세울 때까지 로딩 막을 덮는다. 먼저 걷으면 탐색으로 돌아간 것처럼 보인다.
    const shade = next ? cover() : undefined; if (next) page.boarding?.(how[2]);
    try {
      if (!await mapOpened()) return;
      if (switching) visits.after(() => { change(next, ...how); });
      else if (next !== battle) await turn(next, shade, ...how);
    } finally { if (next) await page.boarded?.(); shade?.close(); }
  }
  /** `panel` 은 전투의 멈춤 화면에서 고른 나가기다. control: 진행을 보일 단추 / over(): 화면이 바뀌기 앞서 결산 판을 닫는다 / failed(글): 나가지 못해 판을 돌려준다 */
  async function turn(next, shade, fromHistory = false, fromBoot = false, operation, panel = {}) {
    page.leaving();
    switching = true; going = next;
    const control = fromBoot ? document.querySelector('[data-entry=battle]') : panel.control ?? button, source = map.renderer;
    control.setAttribute('aria-busy', 'true');
    if (fromBoot && !home.resting) boot.descending(true);
    performance.mark('모드 전환 누름');
    const progress = readyLine(control);
    try {
      progress(.12);
      const saved = next && fromHistory && history.state?.argosOperation;
      if (saved) operation = { ...saved, fresh: false };
      let center = map.coords(next ? source?.looking?.() : source?.mode?.tankPoint);
      if (operation) center = plan.placeOf(operation, await plan.index());
      if (reopens(next, fromHistory, operation, center)) await never();
      if (next && !map.renderer?.tiled) {
        await map.choose('3d', Boolean(map.renderer), center);
        if (!map.renderer?.tiled) throw new Error('3D 지도를 열지 못했습니다.');
      }
      const { mode } = map.renderer, at = center && map.frame().point(center[1], center[0]);
      if (next) await field.raise(mode, { at, progress, operation,
        record() { if (!fromHistory && !visits.moved) record(true, address(true, center), operation); } });
      else await mode.stageExplore(progress);
      const nextAddress = address(next, center);
      shade?.close();
      panel.over?.();
      await fade(() => home.resting ? home.picture() : source?.snapshot() ?? (fromBoot ? home.picture() : undefined), !fromBoot && day.night, seconds => mixModes(mode, next, seconds),
        () => swap(next, { fromHistory, fromBoot, operation, nextAddress }), fromBoot, home.resting);
    } catch (error) {
      if (next) { field.broke(); map.renderer?.mode?.hideMap?.(false); }
      const back = map.rollback();
      if (back) page.controls(back);
      if (fromBoot) { boot.descending(false); boot.failed(); }
      // 전투가 이어지면 탐색의 상태 줄은 보이지 않는다.
      else if (!next && battle && panel.failed) panel.failed('탐색 지도를 열지 못했습니다. 다시 누르세요.');
      else if (!next && battle) map.renderer?.mode?.notice(say('탐색 지도를 열지 못했습니다. 다시 누르세요.'));
      else if (next) page.stopped('전투 화면을 열 수 없습니다.', () => { change(true, false, false, operation); });
      else page.say('탐색 지도를 열지 못했습니다. 다시 누르세요.');
      console.error(error);
      tellFailure(next ? 'battle_failed' : 'map_failed');
    } finally {
      progress(0);
      control.removeAttribute('aria-busy');
      switching = false; field.over();
      visits.resume();
    }
  }

  /** 작전 화면을 열고, 고른 작전이 있으면 투입한다. `entry` 는 작전 주소로 바로 들어온 것이다. */
  async function deploy(fromBoot = false, entry = false) {
    if (plan.open || switching) return;
    plan.begin(); intro?.wake();
    if (fromBoot) { boot.choice = undefined; home.hush(); }
    page.prefetch();
    try {
      const operation = await plan.choose({
        center: () => fromBoot || entry ? undefined : looking(), cancelled: () => visits.pending, cover, launch: () => mustReopen(true) || intro?.begin(), // 페이지를 새로 열면 그 페이지의 로딩이 대신한다.
        map: { renderer: () => map.renderer, stage: () => map.views().map(({ renderer }) => renderer?.mode).find(mode => mode?.previewOperation), standing: () => fromBoot ? opening : undefined, tiled: () => map.renderer?.tiled ? undefined : map.choose('3d', Boolean(map.renderer), looking()) },
      });
      if (operation && !visits.pending) {
        if (fromBoot) await opening;
        await change(true, false, fromBoot, operation);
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

  /** 첫 화면에서 고른 모드로 들어간다. */
  async function accept(next, fromHistory = false) {
    if (switching || plan.open || boot.loading) return;
    if (next === 'battle' && !fromHistory) { deploy(true); return; }
    if (map.loading && !await mapOpened() || switching || plan.open || !boot.onScreen) return;
    plan.release();
    if (next === 'battle') { home.hush(); await change(true, true, true); return; }
    switching = true; going = false;
    if (!home.resting) boot.descending(true);
    try {
      if (home.resting) await home.lookAround(boot);
      else if (map.renderer?.flyingOver) await map.renderer.leaveFlight(fromHistory ? keptPlace(map) : undefined);
      else await map.choose('3d');
      const to = address(false, looking());
      if (!fromHistory && !visits.pending) history.pushState(null, '', location.pathname + to);
      boot.leave(); if (fromHistory) map.stand?.(); // 주소의 자리는 비행이 둘레를 미리 짓지 않았다
    } catch (error) {
      boot.descending(false);
      map.renderer?.resumeFlight?.();
      console.error(error);
    } finally {
      boot.choice = undefined;
      switching = false;
      visits.resume();
    }
  }
  /** 로딩 막이 덮은 전투를 끝낸다. 지도가 비행을 열며 그리기를 멈출 때까지 쉬지 않으므로 탐색은 한 장도 그리지 않는다. */
  function endBattle() {
    mixModes(map.renderer.mode, false, .3);
    for (const step of swap(false, { fromHistory: true })) void step;
  }
  /** 첫 화면으로 돌아간다. 전투에서는 탐색을 거치지 않고, 새 판이 나왔어도 페이지를 새로 열지 않는다. */
  async function returnToBoot() {
    if (home.resting || battle && map.loading && !await mapOpened() || visits.pending) return;
    await home.open(boot, () => { if (battle) endBattle(); });
  }
  /** 뒤로 가기와 앞으로 가기가 고른 주소의 화면으로 바꾼다. 전투에서 메인화면으로 나온 칸에서 뒤로 가면 이미 선 첫 화면이 이어진다. */
  async function restore(to) {
    if (firstScreen(location.pathname, to)) menu();
    // 다른 도시의 지도로 연 페이지에는 첫 화면이 없다.
    if (!boot && firstScreen(location.pathname, to)) {
      leaveMusic();
      field.drop();
      battle = false;
      reloadInFront();
      return;
    }
    page.leaving();
    const view = to.get('view'), fighting = to.has('battle');
    if (boot && homeward(to)) {
      if (!battle && boot.onScreen && !boot.loading && map.renderer?.flyingOver) return;
      leaveMusic();
      await (opening = returnToBoot());
    } else if (boot?.onScreen) {
      await opening;
      if (visits.pending || !boot.onScreen) return;
      await accept(fighting ? 'battle' : 'explore', true);
      if (!visits.pending && view === '2d' && !battle) await map.choose('2d');
    } else if (fighting !== battle) {
      if (fighting && map.loading === '2d' && map.parked) await map.choose('3d');
      if (visits.pending) return;
      await change(fighting, true);
      if (!visits.pending && !fighting && view === '2d') await map.choose('2d');
    } else if (view === '3d' || view === '2d') await map.choose(view);
  }

  return {
    visits, deploy, accept,
    get battle() { return battle; },
    get switching() { return switching; },
    /** 앱을 켜 둔 사이 새 판이 나왔다. 다음에 모드를 바꿀 때 새로 연다. */
    outdate() { outdated = true; },
    /** 지도 단추. 모드를 바꾸는 중이면 다 바꾼 뒤에 마지막으로 누른 지도로 간다. */
    look(view) {
      if (!switching) return map.choose(view);
      if (view === host.dataset.mode && !visits.pending) return;
      const to = new URLSearchParams(address(false, looking()));
      to.set('view', view);
      record(false, '?' + to);
      return visits.visit(to);
    },
    /** 다른 동네를 골랐다. 지도가 열리기를 기다리던 전환은 그만둔다. */
    dismiss() { picked++; },
    /** 첫 화면 뒤에서 서울 비행을 연다. */
    begin() { opening = map.choose('3d'); },
    /** 탐색의 투입 단추. 나가는 중이면 다 나간 뒤에 투입하고, 이미 투입하는 중이면 그대로 간다. */
    press(planned) {
      if (battle) return undefined;
      if (switching) return going ? visits.forget() : visits.after(() => { this.press(planned); });
      return planned ? deploy() : change(true);
    },
    /** 멈춤 화면의 나가기. `to` 가 `home` 이면 첫 화면으로, 아니면 탐색으로 나간다. 투입의 막이 다 걷히기 전에 골랐으면 걷힌 뒤에 나간다. `panel` 은 `turn` 에 적은 것과 같다. */
    async leave(to, panel = {}) {
      if (map.loading && !await mapOpened()) return panel.failed?.();
      if (switching) return visits.after(() => { this.leave(to, panel); });
      if (!battle) return panel.failed?.();
      if (to !== 'home') return change(false, false, false, undefined, panel);
      leaveMusic();
      panel.over?.();
      takeHomePlace();
      if (!menu()) cover();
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
