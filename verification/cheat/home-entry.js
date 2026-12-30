// 정본: [서비스 화면](../../design/UI-CANON.md#서비스-화면)
// 앱과 휴대폰의 검사가 전투에 들어가는 길. 게임보다 먼저 페이지에 넣는 글이라 import 를 쓰지 않는다. 표와 기본값은 home-entry.mjs 가 뒤에 붙인다.
// 첫 화면의 `아르고스 투입`과 작전 화면의 출발 단추를 누르고, 정한 시각과 자리에 세운 뒤 값을 다시 읽어 확인한다. `run` 을 부르기 전에는 아무것도 누르지 않는다.
(() => {
  /** `starts` 는 구역마다의 출발 자리, `rises` 는 1월 1일부터의 해 뜨는 시각, `usual` 은 주지 않은 조건의 값, `openingDay` 는 첫 화면에서 들어온 지도의 날이다. */
  const entry = window.lqEntry = { starts: {}, rises: [], usual: {}, openingDay: 0, skipOpening() {} };
  const look = selector => document.querySelector(selector), sleep = ms => new Promise(done => setTimeout(done, ms));
  const shown = each => Boolean(each) && (each.checkVisibility ? each.checkVisibility({ visibilityProperty: true }) : each.getClientRects().length > 0);
  const broken = () => look('dialog.frame-stalled') ? '화면이 멈췄습니다' : look('#boot[data-error]') ? '첫 화면이 열리지 않았습니다' : look('#overlay[data-error]') ? '전투가 열리지 않았습니다' : undefined;
  async function until(name, check, seconds) {
    for (const end = performance.now() + seconds * 1000; ; await sleep(100)) {
      const bad = broken();
      if (bad) throw new Error(`${name}: ${bad}`);
      const found = check();
      if (found) return found;
      if (performance.now() > end) throw new Error(`${name}: ${seconds}초 안에 되지 않았습니다`);
    }
  }
  const need = (right, why) => { if (!right) throw new Error(why); };

  const handoff = 'lq:validation-deploy';
  const atHome = () => ['/', '/game-map/home.html'].includes(location.pathname);
  const button = () => { const found = look('#boot:not([hidden]):not([data-loading]) [data-entry=battle]'); return found && !found.disabled && !found.closest('[inert]') && shown(found) ? found : undefined; };
  const battleUp = () => document.body.hasAttribute('data-battle') && look('#boot')?.hidden !== false && look('#overlay')?.hidden && !look('.argos-operation[open], [data-entry][aria-busy=true]') && window.__battle?.game && window.__battle.field.clock > 1;
  /** 첫 화면의 단추와 작전 화면의 출발 단추를 누른다. */
  async function press() {
    if (atHome()) {
      const go = await until('첫 화면의 투입 단추', button, 120);
      const turn = look('.boot-turn');
      if (turn && turn.dataset.city !== 'seoul') { turn.click(); await until('첫 화면의 도시', () => look('.boot-turn').dataset.city === 'seoul', 60); }
      if (document.body.dataset?.page === 'home') {
        sessionStorage.setItem(handoff, '1');
        go.click();
        return false;
      }
      go.click();
    } else {
      need(location.pathname === '/game-map/battle.html' && sessionStorage.getItem(handoff) === '1',
        '첫 화면에서 선택한 전투가 아닙니다: ' + location.pathname);
      sessionStorage.removeItem(handoff);
    }
    entry.skipOpening();
    (await until('작전 화면의 출발 단추', () => look('.argos-operation[open] [data-go]:enabled'), 90)).click();
    await until('전투', battleUp, 150);
    return true;
  }

  /** 한국의 오늘. 1월 1일이 1이다. */
  function today() {
    const korea = new Date(Date.now() + 9 * 36e5);
    return Math.floor((korea - Date.UTC(korea.getUTCFullYear(), 0, 1)) / 864e5) + 1;
  }
  const dial = () => { const found = look('#timeline .time-dial'); need(found, '전투의 시계가 없습니다'); return found; };
  const minute = () => Number(dial().getAttribute('aria-valuenow'));
  /** 시계의 날은 해 뜨는 시각으로만 읽을 수 있다. */
  const onDay = day => (dial().getAttribute('aria-description') ?? '').includes(entry.rises[(day - 1) % 365] ?? '없는 날');
  /** 화면의 시계를 휠로 돌려 오늘의 `clock` 에 맞춘다. 10px 이 1분이다. `turn` 이 거짓이면 맞는지만 본다. */
  async function setClock(clock, turn) {
    const [, hour, rest] = /^(\d{1,2}):(\d{2})$/.exec(clock) ?? [], target = hour * 60 + Number(rest), day = today(), right = () => Math.abs(minute() - target) <= 1 && onDay(day);
    need(target >= 0 && target < 1440, '시각을 읽지 못했습니다: ' + clock);
    if (turn) {
      need(onDay(entry.openingDay), '첫 화면에서 들어온 전투의 날이 다릅니다: ' + dial().getAttribute('aria-description'));
      look('#timeline').dispatchEvent(new WheelEvent('wheel', { deltaY: -((day - entry.openingDay) * 1440 + target - minute()) * 10, bubbles: true, cancelable: true }));
    }
    await until(`오늘 ${clock} 의 시계`, right, 15);
  }

  /** 주소로 열던 전투와 같은 출발 자리. `at`(위도,경도)에서 가장 가까운 구역의 것이고, `at` 이 없으면 `region` 의 것이다. */
  function startOf({ region, at }) {
    const { frame } = window.__battle.world, spot = id => { const [dx, dz] = frame.shift(id), { at: [x, z], yaw } = entry.starts[id]; return { at: [x + dx, z + dz], yaw }; };
    if (!at) return spot(region);
    const [latitude, longitude] = at.split(',').map(Number);
    need(Number.isFinite(latitude) && Number.isFinite(longitude), '자리를 읽지 못했습니다: ' + at);
    const [x, z] = frame.point(longitude, latitude), away = each => Math.hypot(each.at[0] - x, each.at[1] - z);
    return Object.keys(entry.starts).map(spot).reduce((best, each) => away(each) < away(best) ? each : best);
  }
  const off = ({ at: [x, z] }) => { const { position } = window.__battle.tankRoot; return Math.hypot(position.x - x, position.z - z); };
  const turned = ({ yaw }) => { const by = window.__battle.tankRoot.rotation.y - yaw; return Math.abs(Math.atan2(Math.sin(by), Math.cos(by))); };
  /** 전차를 세우고 둘레의 조각이 모두 설 때까지 기다린다. */
  async function stand(start) {
    const { field, position } = window.__battle;
    field.lockDrive(true);
    try {
      position(start);
      await until('출발 자리의 지도 조각', () => field.ready2(...start.at), 60);
      let quiet = 0;
      await until('출발 자리 둘레의 지도 조각', () => (quiet = [...field.tiles.values()].every(tile => tile.state === 'built') ? quiet + 1 : 0) >= 15, 90);
      // 조각이 서기 전에는 땅의 높이를 몰랐다. 같은 자리에 한 번 더 놓는다.
      position(start);
      await sleep(300);
      need(off(start) < 1 && turned(start) < .05, `전차가 출발 자리에 서지 않았습니다. ${off(start).toFixed(1)}m 떨어짐`);
    } finally { field.lockDrive(false); }
  }

  /** 전투에 들어가 조건대로 섰는지 확인한 값을 돌려준다. 하나라도 확인하지 못하면 까닭을 던지므로, 부른 쪽은 재지 않는다.
   * `entry` 가 `address` 면 첫 화면의 문이 없던 옛 판이다. 주소로 열린 전투의 조건을 확인만 한다. 새 판을 그렇게 열면 첫 화면이 떠서 실패한다. */
  entry.run = async given => {
    const { region, at, clock, seed, entry: way = 'home' } = { ...entry.usual, ...given }, old = way === 'address';
    need(old || way === 'home', '모르는 입장 방법: ' + way);
    need(entry.starts[region], '모르는 구역: ' + region);
    need(old || region === entry.usual.region, `첫 화면은 ${entry.usual.region} 의 지도만 엽니다: ${region}`);
    if (old) {
      await until('옛 판의 전투', () => { need(!button(), '이 판은 주소로 전투를 열지 않습니다. 옛 판으로 적지 마세요'); return battleUp(); }, 150);
      need(!atHome(), '옛 판의 전투 주소가 아닙니다');
    } else if (!await press()) return;
    const { field } = window.__battle;
    need(field.seeded && field.seed === Number(seed), `씨앗이 다릅니다: ${field.seed}, 있어야 할 값 ${seed}`);
    await setClock(clock, !old);
    const start = startOf({ region, at });
    if (old) need(off(start) < 60, `옛 판이 출발 자리에서 열리지 않았습니다. ${off(start).toFixed(1)}m 떨어짐`);
    else await stand(start);
    need(battleUp(), '전투가 화면에 없습니다');
    // 재는 대본은 자리와 시각을 주소에서 읽어 결과에 적는다. 위에서 확인한 값만 적는다.
    if (!old) {
      const address = new URLSearchParams(location.search);
      if (at) address.set('at', at);
      address.set('clock', clock);
      history.replaceState(history.state, '', '?' + address);
    }
    const { x, z } = window.__battle.tankRoot.position;
    return { entry: way, region, at, clock, seed: field.seed, spot: [+x.toFixed(1), +z.toFixed(1)] };
  };
})();
