// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 휴대폰과 태블릿에서 두 판을 견주는 장면. 아이폰·아이패드는 시험 앱의 pair.js 자리에(ios/), 안드로이드는 phone-frames.mjs가 게임보다 먼저 넣는다. import를 쓰지 않는다.
// 적 없이 세운 전차로 기본 시점과 탑뷰를 재고, 40채를 부순 뒤 같은 시점과 주포를 계속 쏘아 연기가 찬 때를 재고, 마지막에 적과 웨이브를 푼다.
(() => {
  window.localStorage?.setItem('lq-battle-fps', '1');
  const metered = () => document.querySelector('#battle-meter')?.hidden === false, dark = 'FPS 표시가 꺼져 있음';
  const pair = window.lqPair = {}, ask = window.requestAnimationFrame.bind(window), { prototype } = WebGL2RenderingContext, sleep = ms => new Promise(done => setTimeout(done, ms));
  let rows, row, seen, last, calls = 0, shaders = 0;
  for (const kind of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) { const plain = prototype[kind]; prototype[kind] = function (a, b, c, d, e, f) { calls++; return plain.call(this, a, b, c, d, e, f); }; }
  const link = prototype.linkProgram; prototype.linkProgram = function (program) { shaders++; return link.call(this, program); };
  // 한 장의 계산은 화면 갱신 하나에 부른 함수들이 메인 스레드에서 쓴 시간을 모두 더한 것이다.
  window.requestAnimationFrame = work => ask(time => {
    if (!rows) { last = undefined; return work(time); }
    if (seen !== time) { if (row) row.calls = calls; calls = 0; row = last === undefined ? undefined : { gap: time - last, work: 0, draw: 0, calls: 0 }; if (row) rows.push(row); seen = last = time; }
    const own = row, from = performance.now();
    try { return work(time); } finally { if (own) own.work += performance.now() - from; }
  });
  function watch(renderer) { const plain = renderer.render; let depth = 0; renderer.render = function (...all) { const from = depth++ ? 0 : performance.now(); try { return plain.apply(this, all); } finally { if (!--depth && row) row.draw += performance.now() - from; } }; }
  const tenth = value => +value.toFixed(1);
  /** `over`는 한 갱신(16.7ms)을 넘긴 장의 비율이다. 화면 시각이 1ms로 반올림되는 브라우저가 있어 18.3ms(16.7의 1.1배)에서 자른다. */
  pair.sum = list => {
    if (!list.length) return { frames: 0 };
    const gaps = list.map(each => each.gap).sort((a, b) => a - b), n = gaps.length, sum = key => list.reduce((all, each) => all + each[key], 0), at = share => tenth(gaps[Math.min(n - 1, Math.floor(n * share))]), slow = gaps.slice(Math.floor(n * .95)), over = ms => tenth(100 * gaps.filter(gap => gap > ms).length / n);
    return { frames: n, fps: tenth(1000 * n / sum('gap')), median: at(.5), p95: at(.95), slow5: tenth(slow.reduce((all, gap) => all + gap, 0) / slow.length), max: tenth(gaps[n - 1]), over: over(18.3), over34: over(34), work: tenth(sum('work') / n), workMax: tenth(Math.max(...list.map(each => each.work))), draw: tenth(sum('draw') / n), calls: Math.round(sum('calls') / n) };
  };
  async function until(check, seconds) { for (const end = performance.now() + seconds * 1000; performance.now() < end; await sleep(200)) { if (check()) return true; } return false; }
  async function fell(n) {
    const { field, game, tankRoot } = window.__battle, { x, z } = tankRoot.position, away = b => Math.hypot(b.x - x, b.z - z);
    const chosen = [...field.near(x, z, 260)].filter(b => !b.isDeck && !b.lasting && !b.over && b.tile.state === 'built' && b.state === 'intact').sort((a, b) => away(a) - away(b)).slice(0, n);
    await until(() => { let left = 0; for (const b of chosen) { if (b.state !== 'ruined') left++; if (b.state === 'intact') game.damageBuilding(b, b.maxHp * 4, new tankRoot.position.constructor(b.x, b.baseY + 3, b.z)); } return !left; }, 45);
    return chosen.filter(b => b.state === 'ruined').length;
  }
  /** `tell`은 지금까지의 결과를, `mark`는 구간의 이름을 받는다. `only`면 그 장면 하나만 길게 돈다(함수별 시간을 뽑을 때). */
  pair.run = async ({ seconds = 15, level = 6, fell: many = 40 }, tell, mark = () => {}, only = window.lqRun?.only) => {
    const told = { complete: false, seconds, phases: [] }, say = more => tell({ ...told, ...more });
    if (!await until(() => window.__battle?.game && window.__battle.field.clock > 1 && document.querySelector('#overlay')?.hidden, 150)) return tell({ ...told, complete: true, problem: '전투가 150초 안에 열리지 않았습니다' });
    if (!await until(metered, 5)) return tell({ ...told, complete: true, 'FPS 표시': '꺼져 있음', problem: dark });
    told['FPS 표시'] = '켬';
    told.loaded = tenth(performance.now() / 1000);
    const B = window.__battle, { field, late, renderer, game } = B, waves = field.advanceWave; let eye = [34, .36], gun = 0;
    watch(renderer); told.canvas = [renderer.domElement.width, renderer.domElement.height];
    const tie = () => { late.tgtDist = eye[0]; late.tgtPitch = eye[1]; ask(tie); }; tie();
    late.enemyFireEnabled = false; late.mainAutoAim = false; if (field.tour) field.tour.fight = false;
    field.advanceWave = () => {}; field.lockDrive(true); game.clearAllEnemies?.(); B.hold?.(false);
    const fire = on => { clearInterval(gun); gun = 0; if (on) { game.fireSalvo(); gun = setInterval(() => game.fireSalvo(), 760); } };
    async function measure(name) {
      const before = shaders; let foes = 0, n = 0; const count = setInterval(() => { n++; foes += game.enemies.filter(enemy => enemy.alive).length; }, 250);
      rows = []; row = undefined; await sleep(seconds * 1000); const got = rows; rows = undefined; clearInterval(count);
      const phase = { name, ...pair.sum(got), foes: tenth(foes / Math.max(1, n)), wrecks: game.crushedWrecks?.length ?? 0, shaders: shaders - before }; told.phases.push(phase); if (!metered()) Object.assign(told, { 'FPS 표시': '도는 동안 꺼짐', problem: '도는 동안 FPS 표시가 꺼져 불합격' }); mark(name); say();
    }
    const near = [34, .36], top = [185, .95], want = name => !only || only === name;
    mark('열림'); say(); await sleep(8000);
    // `far`면 같은 판에서 먼 화소의 짧은 식만 켬·끔·끔·켬으로 바꿔 가며 잰다. 끔은 섞기 시작하는 거리를 0으로 두는 것이라 셰이더의 갈림길은 남는다.
    if (window.lqRun?.far) {
      const paint = B.world.lighting.farPaint, whole = paint?.to; if (!paint) return tell({ ...told, complete: true, problem: '먼 화소의 짧은 식이 없는 판이다' });
      told.fell = await fell(many); await sleep(6000);
      for (const [view, at] of [['기본', near], ['탑뷰', top]]) { eye = at; await sleep(3000); for (const on of [true, false, false, true, true, false, false, true]) { paint.to = on ? whole : 0; await sleep(1500); await measure(`부순 뒤 ${view} 먼 화소 ${on ? '켬' : '끔'}`); } }
      paint.to = whole; return tell({ ...told, complete: true });
    }
    if (want('기본')) await measure('기본');
    if (want('탑뷰')) { eye = top; await sleep(3000); await measure('탑뷰'); eye = near; await sleep(1500); }
    if (many) { told.fell = await fell(many); say(); await sleep(6000); }
    if (want('부순 뒤 기본')) await measure('부순 뒤 기본');
    if (want('부순 뒤 탑뷰')) { eye = top; await sleep(3000); await measure('부순 뒤 탑뷰'); }
    if (want('부순 뒤 탑뷰 주포 계속')) { eye = top; await sleep(3000); fire(true); await sleep(6000); await measure('부순 뒤 탑뷰 주포 계속'); fire(false); await sleep(3000); }
    if (want('부순 뒤 기본 주포 계속')) { eye = near; await sleep(2000); fire(true); await sleep(6000); await measure('부순 뒤 기본 주포 계속'); fire(false); await sleep(3000); }
    if (want('부순 뒤 탑뷰 웨이브')) { eye = top; field.advanceWave = waves; if (field.tour) field.tour.fight = true; late.enemyFireEnabled = true; late.mainAutoAim = true; field.restartWaves(level); await sleep(8000); await measure('부순 뒤 탑뷰 웨이브'); }
    Object.assign(told, { complete: true, wave: field.waves.number, lost: renderer.getContext().isContextLost() }); tell(told);
  };
})();
