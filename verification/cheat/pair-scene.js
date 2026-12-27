// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 두 빌드를 견주는 장면. 게임보다 먼저 페이지에 넣는 글이라 import 를 쓰지 않는다. 게임 코드는 그대로 두고 `debug` 로 연 창구(`__battle`)와 바깥에서 끼운 셈만 쓴다.
// 전차를 세우고 정한 웨이브와 탑뷰로 한 번 재고, 둘레의 건물을 무너뜨린 뒤 같은 자리에서 다시 잰다.
(() => {
  const pair = window.lqPair = {}, ask = window.requestAnimationFrame.bind(window), { prototype } = WebGL2RenderingContext;
  let rows, row, seen, last, calls = 0, shaders = 0;
  // 게임의 FPS 표시를 켠 채로만 잰다. 전투가 열리기 전에 적어야 처음부터 켜져 있다.
  window.localStorage?.setItem('lq-battle-fps', '1');
  const metered = () => document.querySelector('#battle-meter')?.hidden === false, dark = 'FPS 표시가 꺼져 있음';
  for (const kind of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) { const plain = prototype[kind]; prototype[kind] = function (a, b, c, d, e, f) { calls++; return plain.call(this, a, b, c, d, e, f); }; }
  const link = prototype.linkProgram;
  prototype.linkProgram = function (program) { shaders++; return link.call(this, program); };
  // 한 장의 메인 스레드 계산은 그 장에 부른 함수들의 시간을 더한 것이다.
  window.requestAnimationFrame = work => ask(time => {
    if (!rows) { last = undefined; return work(time); }
    if (seen !== time) { if (row) row.calls = calls; calls = 0; row = last === undefined ? undefined : { gap: time - last, work: 0, draw: 0, calls: 0 }; if (row) rows.push(row); seen = last = time; }
    const own = row, from = performance.now();
    try { return work(time); } finally { if (own) own.work += performance.now() - from; }
  });
  /** 그리기 부름은 three.js 의 render 안에서 보낸 시간이다. 안에서 다시 부르는 그리기는 한 번만 센다. */
  function watch(renderer) {
    const plain = renderer.render;
    let depth = 0;
    renderer.render = function (...all) { const from = depth++ ? 0 : performance.now(); try { return plain.apply(this, all); } finally { if (!--depth && row) row.draw += performance.now() - from; } };
  }
  const tenth = value => +value.toFixed(1), sleep = ms => new Promise(done => setTimeout(done, ms));
  pair.sum = list => {
    if (!list.length) return { frames: 0 };
    const gaps = list.map(each => each.gap).sort((a, b) => a - b), n = gaps.length, sum = key => list.reduce((all, each) => all + each[key], 0), at = share => tenth(gaps[Math.min(n - 1, Math.floor(n * share))]), slow = gaps.slice(Math.floor(n * .95)), over = ms => tenth(100 * gaps.filter(gap => gap > ms).length / n);
    return { frames: n, fps: tenth(1000 * n / sum('gap')), median: at(.5), p95: at(.95), slow5: tenth(slow.reduce((all, gap) => all + gap, 0) / slow.length), max: tenth(gaps[n - 1]), over34: over(34), over50: over(50), work: tenth(sum('work') / n), draw: tenth(sum('draw') / n), calls: Math.round(sum('calls') / n) };
  };
  async function until(check, seconds) { for (const end = performance.now() + seconds * 1000; performance.now() < end; await sleep(200)) { if (check()) return true; } return false; }

  /** 재는 동안 시점을 붙들고 적과 잔해의 수를 센다. */
  async function measure(name, seconds, hold, tell) {
    const { game } = window.__battle, herd = { n: 0, foes: 0, wrecks: 0, most: 0 }, phase = { name, windows: [] }, before = shaders;
    const count = setInterval(() => { const foes = game.enemies.filter(enemy => enemy.alive).length; herd.n++; herd.foes += foes; herd.wrecks += game.crushedWrecks.length; herd.most = Math.max(herd.most, foes); }, 250);
    const whole = [];
    for (let past = 0; past < seconds; past += 10) {
      hold(); rows = []; row = undefined;
      await sleep(Math.min(10, seconds - past) * 1000);
      whole.push(...rows); phase.windows.push(pair.sum(rows)); rows = undefined;
      tell(phase);
    }
    clearInterval(count);
    return Object.assign(phase, pair.sum(whole), { foes: tenth(herd.foes / herd.n), most: herd.most, wrecks: tenth(herd.wrecks / herd.n), shaders: shaders - before });
  }
  /** 가까운 온전한 건물 `n` 채를 게임의 피해 함수로 무너뜨리고 다 무너질 때까지 기다린다. 무너진 수를 돌려준다. */
  async function fell(n) {
    const { field, game, tankRoot } = window.__battle, { x, z } = tankRoot.position, away = b => Math.hypot(b.x - x, b.z - z);
    const chosen = [...field.near(x, z, 260)].filter(b => !b.isDeck && !b.lasting && !b.over && b.tile.state === 'built' && b.state === 'intact').sort((a, b) => away(a) - away(b)).slice(0, n);
    await until(() => { let left = 0; for (const b of chosen) { if (b.state !== 'ruined') left++; if (b.state === 'intact') game.damageBuilding(b, b.maxHp * 4, new tankRoot.position.constructor(b.x, b.baseY + 3, b.z)); } return !left; }, 45);
    return chosen.filter(b => b.state === 'ruined').length;
  }
  /** `tell` 은 10초마다 지금까지의 결과를, `mark` 는 구간의 이름을 받는다. `열림` 은 전투가 열린 때이고 나머지는 그 구간을 다 잰 때다. */
  pair.run = async ({ seconds = 60, settle = 12, dist = 185, pitch = .95, level = 6, fell: many = 40, drive = false }, tell, mark = () => {}) => {
    const told = { complete: false, seconds, scene: { dist, pitch, level, drive }, phases: [] }, say = more => tell({ ...told, ...more });
    const ready = () => window.__battle?.game && window.__battle.field.clock > 1 && document.querySelector('#overlay')?.hidden;
    if (!await until(ready, 150)) return tell({ ...told, complete: true, problem: '전투가 150초 안에 열리지 않았습니다' });
    if (!await until(metered, 5)) return tell({ ...told, complete: true, 'FPS 표시': '꺼져 있음', problem: dark });
    told['FPS 표시'] = '켬';
    told.loaded = tenth(performance.now() / 1000);
    const { field, late, renderer, tankRoot } = window.__battle, hold = () => { late.tgtDist = dist; late.tgtPitch = pitch; };
    watch(renderer);
    field.lockDrive(!drive); if (drive) field.startAutomaticDrive();
    field.restartWaves(level); late.mainAutoAim = true; hold();
    const eyes = setInterval(hold, 250);
    Object.assign(told, { canvas: [renderer.domElement.width, renderer.domElement.height], at: [tenth(tankRoot.position.x), tenth(tankRoot.position.z)] });
    mark('열림'); say(); await sleep(settle * 1000);
    told.phases.push(await measure('그대로', seconds, hold, phase => say({ now: phase }))); mark('그대로');
    if (many) {
      told.fell = await fell(many); say(); await sleep(6000);
      told.phases.push(await measure('부순 뒤', seconds, hold, phase => say({ now: phase })));
    }
    if (many) mark('부순 뒤');
    clearInterval(eyes);
    if (!metered()) Object.assign(told, { 'FPS 표시': '도는 동안 꺼짐', problem: '도는 동안 FPS 표시가 꺼져 불합격' });
    Object.assign(told, { complete: true, wave: field.waves.number, to: [tenth(tankRoot.position.x), tenth(tankRoot.position.z)] });
    tell(told);
  };
})();
