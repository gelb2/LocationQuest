// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 움직이는 전투의 한 바퀴를 돌린다. 같은 자리에서 같은 길로 떠나고, route.js 의 시각표대로 시점을 옮기고 일을 시킨다.
import { SECONDARY_IDS, SLOT_IDS } from '../../../../game-mode/src/weapons/catalog.js';
import { cutLap, events, lapFaults, lapSeconds, viewAt } from './route.js';
import { shadeOf } from './shade.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:trip');
const five = SECONDARY_IDS.slice(0, SLOT_IDS.length), broken = 2, settle = 1.2;

/** `foes` 는 채울 적의 수, `wrecks` 는 쌓아 둘 잔해의 수다. */
export function openTrip(gate, { foes, wrecks: heap = 0 }) {
  const home = gate.home(), goal = gate.goalFrom(home.at), aim = gate.block();
  let fed = 0, falling;
  /** 정한 수까지 채운다. 종류의 차례는 바퀴마다 처음부터다. */
  function fill() { for (let blocked = 0; blocked < 3 && gate.alive() < foes;) { const kind = ['heavy', 'light', 'air'][fed++ % 3]; if (gate.spawn(kind, 1, { near: 30, far: 90 })) blocked = 0; else blocked++; } }
  /** 적을 채우고, 잔해가 모자라면 먼저 온 적을 부수고 다시 채운다. 잔해는 10초 뒤에 사라지므로 한 번에 넷까지 부순다. */
  function feed() {
    fill();
    for (let n = 0; n < 4 && gate.wrecks() < heap && gate.ruin(); n++) fill();
  }
  const jobs = {
    fell() { falling = gate.fell(broken); },
    target(done) { if (gate.otherTarget && !gate.nextTarget()) done.targets++; },
  };
  const skill = (name, done) => { if (gate.strike(name, aim).used) done.skills.push(name); };
  const door = (id, open, done) => {
    // 이미 그 모습이면 한 번 되돌린 뒤 누른다.
    if (gate.doorOpen(id) === open) gate.turnDoor(id, !open);
    const why = gate.turnDoor(id, open);
    if (why) (done.stuck ??= {})[id] = why; else done.menus.push(id + (open ? ' 열기' : ' 닫기'));
  };
  function act(name, done) {
    if (jobs[name]) jobs[name](done);
    else if (/Open$|Shut$/.test(name)) door(name.slice(0, -4), name.endsWith('Open'), done);
    else skill(name, done);
  }
  return {
    goal: goal.name, broken,
    /** 한 바퀴. `label(시점, 거리)` 는 FPS 표시 위의 줄을 고친다. 잰 장은 떠난 뒤 1.2초부터 센다. */
    async lap(label, { hud = false } = {}) {
      const done = { metres: 0, near: Infinity, far: 0, turned: 0, main: 0, guns: {}, skills: [], fell: 0, collapses: 0, targets: 0, menus: [], meter: true };
      gate.shutDoors();
      gate.backTo(home, goal); gate.mount(five); gate.watchGuns(five);
      fed = 0; falling = undefined;
      const first = viewAt(0), yaw = gate.yaw;
      let next = 0, i = 0, last = gate.spot, turned, shown;
      const ready = performance.now() + settle * 1000;
      await gate.until(() => { gate.look(first.dist, first.pitch, yaw); if (performance.now() > next) { next = performance.now() + 250; feed(); } return performance.now() >= ready; }, settle * 3 + 5);
      const marks = [], tally = gate.begin(), herd = { n: 0, foes: 0, wrecks: 0 };
      gate.watchGuns(five);
      gate.shares.start();
      gate.startFrames();
      const began = performance.now();
      last = gate.spot; next = 0;
      await gate.until(() => {
        const now = performance.now(), t = Math.min(lapSeconds, (now - began) / 1000), view = viewAt(t);
        marks.push([t, gate.frames]);
        gate.look(view.dist, view.pitch, yaw + view.turn);
        // 화면의 줄은 구간이 바뀔 때만 고친다.
        if (view.name !== shown) { shown = view.name; label(shown, view.dist); }
        const [x, z] = gate.spot, step = Math.hypot(x - last[0], z - last[1]), eye = gate.shown;
        last = [x, z];
        if (step < 20) done.metres += step;
        done.near = Math.min(done.near, eye.dist); done.far = Math.max(done.far, eye.dist);
        if (turned !== undefined) done.turned += Math.abs(eye.yaw - turned);
        turned = eye.yaw;
        while (i < events.length && events[i][0] <= t) act(events[i++][1], done);
        if (now > next) { next = now + 250; feed(); falling?.again(); herd.n++; herd.foes += gate.alive(); herd.wrecks += gate.wrecks(); done.meter &&= gate.fps.told()['FPS 표시'] === '켬'; }
        return t >= lapSeconds;
      }, lapSeconds * 3 + 10);
      const ended = performance.timeOrigin + performance.now();
      const taken = gate.stopFrames(), shares = gate.shares.stop(), cut = cutLap(taken, marks);
      Object.assign(done, { metres: Math.round(done.metres), near: Math.round(done.near), far: Math.round(done.far), turned: Math.round(done.turned * 180 / Math.PI), main: tally.shots.main ?? 0, guns: { ...tally.guns }, fell: falling?.down ?? 0, collapses: tally.collapses });
      const each = n => Math.round(n / Math.max(1, herd.n) * 10) / 10;
      return { began: performance.timeOrigin + began, ended, taken, cut, shares, shade: shadeOf(taken, began), done, faults: lapFaults(done, { hud, broken }), foes: each(herd.foes), wrecks: each(herd.wrecks) };
    },
    close() { gate.shares.stop(); gate.shutDoors(); gate.watchGun(); gate.restore(); gate.freeGoal(); },
  };
}
