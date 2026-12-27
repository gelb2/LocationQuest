// 웹에서도 이 파일을 읽고 await window.__lqStress({ scenario: 'mix' })로 실행한다.
// 주소에 debug가 있는 치트판만 쓴다. 이동과 장착은 치트 창구, 나머지 조작은 게임의 단추와 입력이다.
(() => {
  'use strict';
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const el = selector => document.querySelector(selector);
  const current = () => window.__battle;
  const cheat = () => window.__lqCheat;
  const sum = items => Object.values(items).reduce((total, n) => total + n, 0);
  const round = value => Math.round(value * 100) / 100;
  const delta = (end, start) => Object.fromEntries(Object.keys(end).map(key => [key, end[key] - (start[key] ?? 0)]));
  const add = (counts, name, n = 1) => { counts[name] = (counts[name] ?? 0) + n; };
  const sorted = (rows, name) => rows.map(row => row[name]).sort((a, b) => a - b);
  const at = (numbers, fraction) => round(numbers[Math.max(0, Math.ceil(numbers.length * fraction) - 1)]);
  const battleReady = () => current()?.field.ready && cheat()?.state().clock > 1 && el('#overlay')?.hidden;
  async function until(label, test, seconds = 10) {
    const end = performance.now() + seconds * 1000;
    do {
      const found = test();
      if (found) return found;
      await wait(50);
    } while (performance.now() < end);
    throw new Error(label + ' 확인 시간 초과');
  }

  // 호출되지 않은 장과 셰이더를 엮은 장도 전체 기록에서 빼지 않는다.
  function summary(rows) {
    if (!rows.length) return { frames: 0 };
    const gaps = sorted(rows, 'gap'), draws = sorted(rows, 'calls');
    const span = gaps.reduce((a, b) => a + b, 0);
    const longest = rows.reduce((a, b) => b.gap > a.gap ? b : a);
    const shown = rows.filter(row => row.calls > 0).length;
    const result = { frames: rows.length, drawn: shown, seconds: round(span / 1000), fps: round(1000 * shown / span),
      median: at(gaps, .5), p95: at(gaps, .95), p99: at(gaps, .99), max: at(gaps, 1),
      over16_7: gaps.filter(n => n > 16.7).length, over34: gaps.filter(n => n > 34).length, over50: gaps.filter(n => n > 50).length,
      calls: Math.round(draws.reduce((a, b) => a + b, 0) / rows.length), calls95: at(draws, .95), most: at(draws, 1),
      worst: longest, linked: rows.reduce((n, row) => n + row.links, 0) };
    for (const field of ['work', 'update', 'show', 'argos']) {
      const times = sorted(rows, field);
      if (times.every(Number.isFinite)) result[field] = { median: at(times, .5), p95: at(times, .95), max: at(times, 1) };
    }
    result.sixty = 1000 * shown >= 60 * span && gaps[Math.ceil(gaps.length * .95) - 1] <= 16.7;
    return result;
  }

  // 점검할 때만 동기 요청의 앞뒤를 잰다. 경로 이름과 시간만 기록한다.
  function observe(timing, stamp, restore) {
    const methods = new WeakMap(), xhr = XMLHttpRequest.prototype;
    const { open, send } = xhr;
    xhr.open = function (method, path, ...rest) {
      const progress = /^\/__desktop\/progress\/([a-z]+)$/.exec(String(path));
      methods.delete(this);
      if (progress && (method === 'POST' || method === 'DELETE')) {
        methods.set(this, { key: progress[1], method, sync: rest[0] === false });
      }
      return open.call(this, method, path, ...rest);
    };
    xhr.send = function (...args) {
      const meta = methods.get(this);
      if (!meta) return send.apply(this, args);
      const wave = current()?.field.waves.number, from = performance.now();
      try { return send.apply(this, args); }
      finally { timing.push({ ...meta, wave, ms: round(performance.now() - from), t: stamp(), status: this.status }); }
    };
    restore.push(() => { xhr.open = open; xhr.send = send; });
  }

  // WebGL 호출 수만 센다. 앱의 공통 계측기가 있으면 덧씌우지 않는다.
  function countGL(probe, restore) {
    if (Number.isFinite(probe?.draws)) return probe;
    const totals = { draws: 0, links: 0 }, gl = WebGL2RenderingContext.prototype;
    for (const name of ['drawElements', 'drawArrays', 'drawRangeElements', 'drawElementsInstanced', 'drawArraysInstanced', 'linkProgram']) {
      const original = gl[name], key = name === 'linkProgram' ? 'links' : 'draws';
      gl[name] = function (...args) { totals[key]++; return original.apply(this, args); };
      restore.push(() => { gl[name] = original; });
    }
    return totals;
  }

  // 시야 안의 유닛과 실제 상판을 화면 좌표에 대응시킨다. 카메라와 유닛은 읽기만 한다.
  function screen(x, y, z) {
    const { camera } = current(), a = camera.matrixWorldInverse.elements, b = camera.projectionMatrix.elements;
    const u = x * a[0] + y * a[4] + z * a[8] + a[12], v = x * a[1] + y * a[5] + z * a[9] + a[13];
    const w = -(x * a[2] + y * a[6] + z * a[10] + a[14]);
    if (w < camera.near || w > camera.far) return;
    const h = b[0] * u / w - b[8], k = b[5] * v / w - b[9];
    if (Math.abs(h) <= 1 && Math.abs(k) <= 1) return [(h + 1) / 2, (1 - k) / 2];
  }

  function pointer(kind, x, y, button = 0) {
    const canvas = current().renderer.domElement, rect = canvas.getBoundingClientRect();
    canvas.dispatchEvent(new PointerEvent('pointer' + kind, { bubbles: true, cancelable: true, pointerId: 1,
      pointerType: 'mouse', isPrimary: true, button: kind === 'move' ? -1 : button,
      buttons: kind === 'up' ? 0 : button === 2 ? 2 : 1, clientX: rect.left + x * rect.width, clientY: rect.top + y * rect.height }));
  }
  function key(code, type) {
    document.body.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true, cancelable: true }));
  }
  const tap = code => { key(code, 'keydown'); key(code, 'keyup'); };

  // 주포와 호위전차가 같은 사격 이름을 쓴다. 치트의 watchGuns와 같이 장착한 문의 재장전 시작을 센다.
  function shots(ids, counts) {
    const { tankRoot, game, late } = current(), modules = new Map();
    tankRoot.traverse(obj => {
      const data = obj.userData;
      if (data.slot && ids.includes(data.id)) modules.set(data.id, data);
    });
    const missing = ids.filter(id => !modules.has(id));
    if (missing.length) throw new Error('장착한 부포가 보이지 않음 ' + missing.join(' '));
    const guns = [...modules.values()], last = guns.map(gun => gun.fireCd ?? 0);
    const main = game.barrels.map(gun => gun.recoil);
    let pod = late.podMissileGauge;
    return () => {
      for (let i = 0; i < guns.length; i++) {
        const cd = guns[i].fireCd ?? 0;
        if (cd > last[i] + 1e-6) add(counts, guns[i].id);
        last[i] = cd;
      }
      for (let i = 0; i < main.length; i++) {
        const now = game.barrels[i].recoil;
        if (now > main[i] + 1e-6) add(counts, 'main');
        main[i] = now;
      }
      if (late.podMissileGauge < pod - .5) add(counts, 'pod', Math.round(pod - late.podMissileGauge));
      pod = late.podMissileGauge;
    };
  }

  // 음량을 바꾸지 않고 재생기 중단 신호와 효과음이 실제로 재생된 수를 따로 남긴다.
  function listen(stamp, stop) {
    const contexts = new Set(), events = [], media = ['waiting', 'stalled', 'error', 'pause', 'playing', 'ended'];
    const source = AudioBufferSourceNode.prototype, start = source.start;
    const state = event => events.push({ t: stamp(), type: 'context', state: event.target.state, hidden: document.hidden });
    const sound = event => {
      if (event.target instanceof HTMLMediaElement) events.push({ t: stamp(), type: event.type, hidden: document.hidden });
    };
    source.start = function (...args) {
      if (!contexts.has(this.context)) {
        contexts.add(this.context);
        this.context.addEventListener('statechange', state);
        state({ target: this.context });
      }
      return start.apply(this, args);
    };
    for (const type of media) addEventListener(type, sound, true);
    stop.push(() => {
      source.start = start;
      for (const ctx of contexts) ctx.removeEventListener('statechange', state);
      for (const type of media) removeEventListener(type, sound, true);
    });
    return { events, states: () => [...contexts].map(ctx => ctx.state) };
  }

  // 살아 있는 유닛의 중심이 화면 안에 있는데 두 번 연달아 사라진 경우를 기록한다.
  function visibility() {
    let missing = new Map();
    const incidents = [];
    const body = current().scene.children.find(item => item.name === 'Battle escorts')?.children.find(item => item.name === 'Escort body');
    function sample(t) {
      const { scene, game, squad } = current(), now = new Map();
      function check(root, id, escort) {
        const p = root.position;
        if (!screen(p.x, p.y, p.z)) return;
        let node = root, mesh = false;
        while (node?.visible && node !== scene) node = node.parent;
        if (escort) {
          mesh = body?.visible && body.layers.mask !== 0 && body.geometry.instanceCount >= squad.units.filter(each => each.live).length;
          if (root.visible && mesh) return;
        } else if (node === scene) {
          root.traverseVisible(part => { if ((part.isMesh || part.isSprite) && part.layers.mask && part.geometry && part.count !== 0) mesh = true; });
          if (mesh) return;
        }
        const times = (missing.get(id) ?? 0) + 1;
        now.set(id, times);
        if (times === 2) incidents.push({ t, id, visible: root.visible, mesh: Boolean(mesh) });
      }
      for (const enemy of game.enemies) {
        if (!enemy.alive) continue;
        // jets.js가 다음 출격 때까지 숨기는 기체는 화면에 나올 차례가 아니다.
        if (enemy.isJet && (enemy.jetPhase === 'delay' || enemy.jetPhase === 'cooldown')) continue;
        check(enemy.root, enemy.kind + '-' + enemy.id, false);
      }
      squad?.units.forEach((unit, i) => { if (unit.live) check(unit.root, 'escort-' + i, true); });
      missing = now;
    }
    return { incidents, sample };
  }

  function stats() {
    const { field, audioInventory } = current();
    const { breachUsed, buildings, decks, kills, escort, driven, lost, buried, inWall, retired } = field.stats;
    const { active, played, peak, skippedLimit, skippedCooldown } = audioInventory();
    return { ...breachUsed, sent: escort.sent, lostEscort: escort.lost, buildings, decks, kills: sum(kills),
      driven: round(driven), lost, retired, buried, inWall, played, peak, active, skippedLimit, skippedCooldown };
  }
  function census() {
    const { game, squad } = current();
    let ground = 0, air = 0, jets = 0, escorts = 0;
    for (const enemy of game.enemies) if (enemy.alive) {
      if (enemy.isJet) jets++;
      else if (enemy.kind === 'air') air++;
      else ground++;
    }
    for (const unit of squad?.units ?? []) if (unit.live) escorts++;
    return { ground, air, jets, escorts, alive: ground + air + jets };
  }

  // 장면에 실제 생긴 칸을 따라간다. 육교 또는 고가도로의 파괴를 물 위 다리로 중복 집계하지 않는다.
  function terrain() {
    const nearby = [], observed = new Map(), collapsed = [], crossed = { river: 0, bridge: 0 }, routeLog = [];
    const seen = { foot: 0, bridge: 0, viaduct: 0 };
    let last, target;
    function sample(t) {
      const { field, tankRoot } = current(), { x, y, z } = tankRoot.position;
      const deck = field.deckAt(x, z, y + .5), water = field.waterBody(x, z);
      const route = deck && Math.abs((deck.topAt?.(x, z) ?? deck.deckY) - y) < 2 ? 'bridge' :
        !deck && water && field.ford?.wet && field.waterDepth(x, z) > 0 ? 'river' : '';
      if (route !== last?.route) routeLog.push({ t, route, water, deck: deck?.name, x: round(x), z: round(z) });
      if (route && route === last?.route) {
        const distance = Math.hypot(x - last.x, z - last.z);
        if (distance < 12) crossed[route] += distance;
      }
      last = { route, x, z };
      target = undefined;
      for (const piece of field.near(x, z, 195, nearby)) {
        if (!piece.isDeck || piece.lasting || piece.state !== 'intact') continue;
        const link = piece.bridge, type = link.foot || link.strip?.foot ? 'foot' : link.strip ? 'viaduct' : 'bridge';
        if (!observed.has(piece)) {
          observed.set(piece, { type, name: piece.name, part: piece.part });
          seen[type]++;
        }
        if (target && type !== 'foot') continue;
        const point = screen(piece.x, piece.deckY, piece.z);
        if (point) target = point;
      }
      for (const [piece, row] of observed) {
        if (piece.state === 'collapsing' || piece.state === 'ruined') {
          collapsed.push({ t, ...row });
          observed.delete(piece);
        } else if (piece.away) observed.delete(piece);
      }
    }
    return { sample, seen, collapsed, crossed, routeLog, point: () => target };
  }

  // 자동 운전은 한강에서 멈춘다. 물가나 다리까지 이동 키를 누르고 실제로 달린 거리는 위에서 따로 잰다.
  function driveToWater(ground, city) {
    const { field, tankRoot, world, late } = current(), held = new Set();
    function coast() {
      const { x, z } = tankRoot.position;
      for (let r = 30; r <= 780; r += 30) for (let i = 0; i < 24; i++) {
        const yaw = Math.PI * i / 12, a = x + r * Math.sin(yaw), b = z + r * Math.cos(yaw);
        if (field.waterBody(a, b) === 2 && field.waterDepth(a, b) > 0) return [a, b];
      }
      return world.frame.point(126.937, 37.534);
    }
    function nearestDeck() {
      const { x, z } = tankRoot.position;
      const decks = field.near(x, z, 400, []).filter(piece => piece.isDeck && piece.deck && !piece.lasting && piece.state === 'intact');
      const distance = piece => Math.hypot(piece.x - x, piece.z - z);
      const best = decks.sort((a, b) => distance(a) - distance(b))[0];
      return best && [best.x, best.z];
    }
    const goal = city ? nearestDeck() : coast();
    function press(code, active) {
      if (active === held.has(code)) return;
      key(code, active ? 'keydown' : 'keyup');
      if (active) held.add(code); else held.delete(code);
    }
    const release = () => { for (const name of held) press(name, false); };
    function step() {
      if (!goal || ground.crossed.river > 50 || ground.crossed.bridge > 50) return release();
      const { x, z } = tankRoot.position;
      const diff = Math.atan2(goal[0] - x, goal[1] - z) - tankRoot.rotation.y - late.steeringPolicy.yawRate * .32;
      const bend = Math.atan2(Math.sin(diff), Math.cos(diff));
      const moving = ground.crossed.river > 1 || ground.crossed.bridge > 1;
      press('KeyA', !moving && bend > .09);
      press('KeyD', !moving && bend < -.09);
      press('KeyW', moving || Math.abs(bend) < .7);
    }
    return { step, release, goal };
  }

  function views(counts) {
    const buttons = [...document.querySelectorAll('[data-cam]')];
    if (!buttons.length) throw new Error('시점 단추가 없습니다.');
    const names = buttons.map(btn => btn.dataset.cam);
    for (const name of names) counts[name] = 0;
    let step = -1, mode = '', fromYaw, measured = 0, turning = false, nearest = Infinity, farthest = 0, pitchLow = Infinity, pitchHigh = 0;
    const next = now => {
      const { late, renderer } = current(), period = 2.1, index = Math.floor(now / period);
      if (step !== index) {
        step = index;
        const button = buttons[step % buttons.length], previous = el('[data-cam].active')?.dataset.cam;
        button.click();
        mode = button.dataset.cam;
        if (previous !== mode && button.classList.contains('active')) add(counts, mode);
        fromYaw = undefined; turning = false;
      }
      const age = now - step * period, near = step % 2 === 0, high = step % 4 < 2;
      if (age >= .34 && fromYaw === undefined) {
        fromYaw = late.camYaw;
        renderer.domElement.dispatchEvent(new WheelEvent('wheel', { deltaY: near ? -3600 : 3600, bubbles: true, cancelable: true }));
        const a = high ? .2 : .8, b = 1 - a;
        // 2π를 넘도록 끈 뒤 그려진 카메라가 실제로 돈 각을 아래에서 확인한다.
        pointer('down', .88, a, 2);
        for (let i = 1; i <= 10; i++) pointer('move', .88 - .078 * i, a + (b - a) * i / 10, 2);
        pointer('up', .1, b, 2);
        turning = true;
        measured = 0;
      }
      if (turning) {
        const amount = Math.abs(late.camYaw - fromYaw);
        if (!(measured & 1) && amount >= 2 * Math.PI) { add(counts, 'spin'); measured |= 1; }
        if (!(measured & 2) && (near ? late.camDist <= 9.05 : late.camDist >= 184.95)) { add(counts, near ? 'near' : 'far'); measured |= 2; }
        if (!(measured & 4) && (high ? late.camPitch >= 1.47 : late.camPitch <= .07)) { add(counts, high ? 'high' : 'low'); measured |= 4; }
        if (measured === 7) { add(counts, 'combined'); turning = false; }
      }
      nearest = Math.min(nearest, late.camDist); farthest = Math.max(farthest, late.camDist);
      pitchLow = Math.min(pitchLow, late.camPitch); pitchHigh = Math.max(pitchHigh, late.camPitch);
      return mode;
    };
    return { next, names, range: () => ({ nearest: round(nearest), farthest: round(farthest), pitchLow: round(pitchLow), pitchHigh: round(pitchHigh) }) };
  }

  // HUD가 자동으로 닫히는 건카메라는 실제로 표시된 그림에서만 전환을 센다.
  function display(counts) {
    let last;
    return () => {
      const shown = current().field.gun?.shown;
      if (shown && !last) add(counts, 'gunOpen');
      if (last && shown === false) add(counts, 'gunClose');
      last = shown;
    };
  }

  async function setup({ pack, place, level = 6 }) {
    const page = cheat(), catalog = page.catalog(), slots = Object.keys(page.state().loadout);
    const all = catalog.weapons.filter(id => !['main', 'pod'].includes(id));
    if (slots.length !== 5 || all.length < slots.length) throw new Error('부포 목록이나 자리 수를 확인하세요.');
    const loadout = Object.fromEntries(slots.map((slot, i) => [slot, pack == null ? null : all[(i + pack * 5) % all.length]]));
    await page.start({ place, loadout, level, cheats: { gauge: true, arsenal: true, harmless: false } });
    const armed = page.state().loadout;
    if (slots.some(slot => loadout[slot] !== armed[slot])) throw new Error('실제 부포 구성이 다릅니다.');
    return Object.values(armed).filter(Boolean);
  }

  // 첫 무리와 증원이 실제로 나올 자리는 남긴다. 등장 수와 격파는 누른 횟수와 따로 센다.
  function populate(now, spawned) {
    const { field } = current();
    const { ground, air, jets, alive } = census();
    const { group } = field.waves.checkpoint(field.clock);
    const pending = field.waves.stats.pending || (group === undefined ? 0 : field.waves.level.groups[group].length);
    let room = 24 - alive - pending;
    if (room < 1 || field.waves.number < 6) return;
    const turn = Math.floor(now * 10), kind = turn % 2 ? 'light' : 'heavy';
    const order = [!jets ? 'jet' : air < 3 ? 'air' : kind, ground < 5 ? kind : 'air',
      kind === 'light' ? 'heavy' : 'light', 'air'];
    for (const id of order) {
      if (room < 1) break;
      const placed = cheat().spawn(id, Math.min(room, id === 'jet' ? 1 : 4),
        { near: 24, far: id === 'air' ? 40 + turn % 30 : 55 + turn % 36 });
      if (placed) add(spawned, id, placed);
      room -= placed;
    }
  }

  function inputs({ skills, escort, axes, ground, spawned, entries, context }) {
    const due = {}, catalog = cheat().catalog();
    let previous = '', last = 0;
    const ready = (now, name, period) => {
      if (now < (due[name] ?? 0)) return false;
      due[name] = now + period;
      return true;
    };
    function step(now, crowded) {
      const { field, breach } = current();
      if (crowded && ready(now, 'Space', .16)) tap('Space');
      if (crowded && ready(now, 'KeyQ', .16)) tap('KeyQ');
      if (axes) context.view = axes.next(now);
      if (crowded && ready(now, 'spawn', .12)) populate(now, spawned);
      if (ready(now, 'lock', 1.2)) tap('KeyR');
      if (!(skills || escort)) return;
      // 지정 타격은 게임이 켠 단추만 누른다. 누른 횟수와 실제 발동을 구분한다.
      const buttons = document.querySelectorAll('#battle-strikes button');
      if (el('#battle-strikes')?.hidden) el('.breach-tool')?.click();
      for (let i = 0; i < catalog.strikes.length; i++) {
        const name = catalog.strikes[i], isEscort = name === 'escortDeploy';
        if (!(isEscort ? escort : skills) || !breach.ready(i)) continue;
        if (isEscort && field.squad.units.every(unit => unit.live || unit.state === 'drop' || unit.state === 'return')) continue;
        if (!ready(now, name, .25)) continue;
        const was = field.stats.breachUsed[name];
        if (buttons[i] && !buttons[i].hidden) buttons[i].click();
        else tap('Digit' + (i + 1));
        if (breach.aiming === i) {
          const p = ground.point() ?? [.5 + .31 * Math.sin(now * 7), .36 + .18 * Math.cos(now * 3)];
          pointer('down', p[0], p[1]); pointer('up', p[0], p[1]);
          if (breach.aiming === i) tap('Escape');
        }
        if (field.stats.breachUsed[name] > was) {
          context.skill = name; last = now;
          if (name !== previous) entries.push([round(now), name]);
          previous = name;
        }
      }
      if (now > last + .45) context.skill = '';
    }
    return { step };
  }

  async function pause(controls) {
    const menu = '#battle-command[data-paused]';
    if (el(menu)) throw new Error('멈춤 상태에서 시작했습니다.');
    el('#battle-pause').click();
    await until('멈춤', () => el(menu), 4);
    const at = current().field.clock;
    await wait(550);
    if (current().field.clock !== at) throw new Error('멈춤 중에도 전투 시계가 흐릅니다.');
    add(controls, 'pause');
    el('#battle-pause').click();
    await until('계속', () => !el(menu) && current().field.clock > at, 5);
    add(controls, 'resume');
  }
  async function map(controls) {
    el('#battle-map button').click();
    const sheet = await until('목적지 지도', () => el('#battle-navigation[open]'), 5);
    await wait(520);
    if (sheet.querySelector('canvas').width && sheet.getClientRects().length) add(controls, 'mapOpen');
    sheet.click();
    await until('목적지 지도 닫기', () => !sheet.open, 5);
    add(controls, 'mapClose');
  }
  async function returnToBattle(controls, minimize) {
    if (!minimize) return;
    const clock = current().field.clock;
    await minimize();
    await until('창 복귀와 전투 재개', () => !document.hidden && battleReady() && current().field.clock > clock, 10);
    add(controls, 'restored');
  }
  // 건카메라는 표적이 사라지면 닫히고 다시 나타나면 켜진다. 별도 표시 단추가 없다.
  async function gunCycle(controls) {
    if (!current().field.gun?.shown) return;
    const button = el('#cheat-panel .cheat-open'), body = el('#cheat-panel .cheat-body');
    if (body.hidden) button.click();
    const clear = [...body.querySelectorAll('button')].find(item => item.textContent.trim() === '모두 거두기');
    if (!clear || body.hidden || clear.disabled) throw new Error('치트판에서 모두 거두기를 찾지 못했습니다.');
    clear.click();
    button.click();
    await until('표적을 거둔 뒤 건카메라 닫힘', () => !census().alive && current().field.gun?.shown === false, 8);
    await cheat().start({ level: 6, cheats: { gauge: true, arsenal: true, harmless: false } });
    add(controls, 'targetReset');
  }
  async function again() {
    el('#battle-pause').click();
    const go = await until('멈춤의 재출격', () => el('#battle-command[data-paused] [data-exit=resortie]:enabled'));
    await wait(420); go.click();
    const confirm = await until('결산 판', () => el('#battle-debrief[open] .debrief-go:enabled'));
    let operation;
    addEventListener('lq:argos-resortie', event => { operation = event.detail.operation; }, { once: true });
    await wait(450); confirm.click();
    await until('재출격', () => operation?.resortie && !el('#battle-debrief[open], #battle-command[data-paused]') && battleReady(), 40);
    return { origin: operation.origin.id, plan: operation.plan };
  }

  async function fight(options, meter) {
    const { label, seconds, place, pack, move, skills, escort, crowded, mixed, shared } = options;
    const { tell, capture, minimize, gl, saves, consoleErrors, lost, sounds } = meter;
    const mounted = await setup({ pack, place }), controls = {}, fire = {}, spawned = {}, entries = [];
    const ground = terrain(), units = visibility(), axes = move ? views(controls) : null, shown = display(controls);
    const drive = label === 'river' || label === 'city' ? driveToWater(ground, label === 'city') : undefined;
    const context = { view: '기본', skill: '', task: '전투' };
    const act = inputs({ skills, escort, axes, ground, spawned, entries, context });
    const count = shots(mounted, fire), { field, renderer } = current();
    const start = stats(), frames = [], minutes = [], transitions = [], silence = [], events = [];
    const errorsFrom = field.stats.errors.length, lostFrom = lost(), errorAt = consoleErrors.length;
    const watch = { maxEscorts: 0, maxAlive: 0, maxWave: 0, mixedFrames: 0, fullFrames: 0, allFour: 0 };
    const photos = [], at = performance.now(), stamp = () => round(performance.now() - at), entered = Date.now();
    const firstSave = saves.length, states = [], front = { time: 0, peak: 0, calls: 0 };
    const names = [label, ...mounted];
    let last, lastDraws = gl.draws, lastLinks = gl.links, lastWork = gl.work, raf, crashed, lastAction, image, active = true, official;
    let minute = 0, from = 0, prev = start, beforeError = errorAt, beforeLost = lostFrom, beforeVanished = 0;
    let wave, group, pausedAfterWave = false, lastAudio = start.played, silent, nextHealth = 0, nextField = 0, lastArea = '', lastTown = 0;
    let nextCheck = 8;
    const shoot = capture && mixed ? (name, row) => {
      const detail = { name, trigger: row, requested: stamp() };
      photos.push(detail);
      image = capture(name).then(() => { detail.finished = stamp(); }, error => { crashed = error; }).finally(() => { image = undefined; });
    } : null;
    const view = () => {
      const { late, tankRoot, field } = current(), { x, z } = tankRoot.position;
      return { ...context, ...census(), clock: round(field.clock), wave: field.waves.number, x: Math.round(x), z: Math.round(z),
        dist: round(late.camDist), pitch: round(late.camPitch), camera: Boolean(field.gun?.shown), buildings: field.stats.buildings, decks: field.stats.decks };
    };
    const frame = time => {
      try {
        if (!active) return;
        count(); shown();
        if (last != null && time > last) {
          const gap = round(time - last), calls = gl.draws - lastDraws, t = round(time - at);
          const cost = current().cost;
          const row = { t, gap, calls, links: gl.links - lastLinks, ...lastAction,
            work: gl.work == null ? undefined : round(gl.work - lastWork),
            update: calls ? cost.update : 0, show: calls ? cost.show : 0, argos: calls ? cost.argos : 0 };
          frames.push(row);
          const normal = row.task === '전투' && calls > 0 && !row.picture;
          if (normal && row.escorts === 4 && row.ground && row.air + row.jets && row.wave >= 6) {
            watch.mixedFrames++;
            if (row.alive >= 20) watch.fullFrames++;
            if (row.air && row.jets) watch.allFour++;
          }
          // 가장 긴 장을 본 직후의 창을 찍는다. 사진 자체가 늦춘 장으로 다음 사진을 고르지 않는다.
          if (normal && shoot && !image && row.escorts === 4 && row.ground && row.air + row.jets && row.alive >= 20 && row.wave >= 6 &&
            t > front.time + 6000 && (gap > front.peak || calls > front.calls * 1.25 || t >= (photos.length + 1) * 30000)) {
            front.time = t; front.peak = Math.max(front.peak, gap); front.calls = Math.max(front.calls, calls);
            shoot(label + '-load-' + photos.length, row);
          }
        }
        last = time; lastDraws = gl.draws; lastLinks = gl.links; lastWork = gl.work;
        lastAction = { ...view(), picture: Boolean(image), start: stamp() };
        watch.maxEscorts = Math.max(watch.maxEscorts, lastAction.escorts);
        watch.maxAlive = Math.max(watch.maxAlive, lastAction.alive);
        watch.maxWave = Math.max(watch.maxWave, lastAction.wave);
        raf = requestAnimationFrame(frame);
      } catch (error) { crashed = error; }
    };

    const checkpoint = async () => {
      const now = stats(), end = frames.length;
      const part = { label, minute: ++minute, ...summary(frames.slice(from, end)),
        stats: delta(now, prev), callsForHelp: now.sent, errors: consoleErrors.length - beforeError, contextLost: lost() - beforeLost,
        vanished: units.incidents.length - beforeVanished, memory: renderer.info.memory && { ...renderer.info.memory } };
      minutes.push(part);
      from = end; prev = now; beforeLost = lost(); beforeError = consoleErrors.length; beforeVanished = units.incidents.length;
      await tell('stress-minute-' + minute, part);
    };
    const menus = mixed && !shared ? [[12, '목적지', map], [23, '멈춤', pause], [31, '건카메라', gunCycle], [41, '창 최소화', returnToBattle],
      [54, '목적지', map], [70, '멈춤', pause], [83, '창 최소화', returnToBattle], [94, '건카메라', gunCycle],
      [106, '목적지', map], [114, '멈춤', pause]] : [];
    const episode = async (name, action) => {
      drive?.release();
      const began = stamp();
      context.task = name;
      if (lastAction) lastAction.task = name;
      try { await action(controls, minimize); }
      finally { context.task = '전투'; events.push({ name, from: began, to: stamp() }); }
    };
    await tell('stress-start', { label, entered, names, place, ids: axes?.names, before: start, canvas: [renderer.domElement.width, renderer.domElement.height] });
    raf = requestAnimationFrame(frame);
    const hide = window.lqStressHide;
    try {
      // 웹 치트 창구에도 극단시험이 있는 판은 그 대본도 별도로 돌린다.
      // 모바일과 같은 입력을 주고, 창을 내렸다 올리는 부분만 실제 맥 창으로 연결한다.
      if (shared) {
        if (!cheat().runStress) throw new Error('웹 치트 극단시험이 없는 판입니다.');
        if (minimize) window.lqStressHide = () => episode('창 최소화', returnToBattle);
        cheat().runStress({ seconds, view: '극단', hide: Boolean(minimize) }).then(result => { official = result; }, error => { crashed = error; });
      }
      while (shared ? !official : stamp() < seconds * 1000) {
        if (crashed) throw crashed;
        const t = stamp(), elapsed = t / 1000;
        if (elapsed >= (minute + 1) * 60) await checkpoint();
        if (menus.length && elapsed >= menus[0][0]) {
          const [, name, action] = menus.shift();
          await episode(name, action);
          continue;
        }
        const moving = field.waves.checkpoint(field.clock);
        if (moving.number !== wave || moving.group !== group) {
          // 마지막 증원을 마친 뒤에는 checkpoint에 group이 없다. 번호가 바뀌는 다음 웨이브와 나눈다.
          const stop = moving.number >= 6 && group === 1 && moving.group === undefined;
          const pauseToSave = stop && mixed && !shared && !pausedAfterWave;
          transitions.push({ t, wave: moving.number, group: moving.group, stop, pauseToSave, clock: round(field.clock) });
          wave = moving.number; group = moving.group;
          if (pauseToSave) {
            pausedAfterWave = true;
            await episode('웨이브 끝 멈춤', pause);
            continue;
          }
        }
        if (!shared) act.step(elapsed, crowded);
        drive?.step();
        if (t >= nextField) {
          ground.sample(t); units.sample(t); nextField = t + 250;
          const here = current().world.frame.at(current().tankRoot.position.x, current().tankRoot.position.z);
          if (here !== lastArea && t > lastTown + 500) {
            states.push({ t, area: String(here?.id ?? here), ...view() }); lastArea = here; lastTown = t;
          }
        }
        if (t >= nextHealth) {
          const audio = current().audioInventory();
          if (audio.played === lastAudio && !audio.active && lastAction?.alive) {
            if (!silent) silent = { t, ...view() };
          } else if (silent) {
            if (t - silent.t >= 2000) silence.push({ ...silent, to: t });
            silent = undefined;
          }
          lastAudio = audio.played; nextHealth = t + 500;
          if (mixed && elapsed >= nextCheck) {
            nextCheck += 30;
            await tell('stress-check', { label, t, ...view(), tally: delta(stats(), start), fire, controls, watch,
              seen: ground.seen, crossed: ground.crossed, errors: consoleErrors.length, writes: saves.length - firstSave });
          }
        }
        await wait(70);
      }
      if (crashed) throw crashed;
      if (mixed && minute < Math.floor(seconds / 60)) await checkpoint();
    } finally {
      active = false; drive?.release(); cancelAnimationFrame(raf);
      if (shared && minimize) {
        if (hide) window.lqStressHide = hide;
        else delete window.lqStressHide;
      }
      await image;
    }
    if (official) for (const row of official.rows ?? []) {
      if (cheat().catalog().weapons.includes(row.id)) fire[row.id] = row.count;
    }
    if (silent && stamp() - silent.t >= 2000) silence.push({ ...silent, to: stamp() });
    const positive = frames.filter(row => row.task === '전투' && !row.picture && row.calls);
    const groups = Object.create(null);
    for (const row of positive) (groups[row.view] ??= []).push(row);
    const saving = saves.slice(firstSave).map(entry => {
      const t = round(entry.t - at), index = frames.findIndex(row => row.t >= t), frame = frames[index];
      return { ...entry, t, gap: frame?.gap, nextGap: index < 0 ? null : frames[index + 1]?.gap, task: frame?.task, calls: frame?.calls };
    });
    for (const step of transitions) {
      const frame = frames.find(row => row.t >= step.t);
      step.gap = frame?.gap;
      step.saves = saving.filter(write => Math.abs(write.t - step.t) <= 500);
    }
    const total = summary(frames), ending = stats();
    const result = { label, entered, requested: seconds, mounted, fire, inputs: entries, spawned, controls, watch, photos, total, official,
      stats: delta(ending, start), muted: sounds.states(), silence, final: ending, axis: axes?.range(), cameras: axes?.names,
      positions: states, events, minutes, first: summary(frames.filter(row => row.t <= 60000)),
      last: summary(frames.filter(row => row.t > (frames.at(-1)?.t ?? 0) - 60000)),
      active: summary(positive), byView: Object.fromEntries(Object.entries(groups).map(([name, rows]) => [name, summary(rows)])),
      wave: transitions, saving, crossed: ground.crossed, seen: ground.seen, broken: ground.collapsed,
      goal: drive?.goal, route: ground.routeLog,
      vanished: units.incidents, errors: [...field.stats.errors.slice(errorsFrom), ...consoleErrors.slice(errorAt)],
      contextLost: lost() - lostFrom, rawShots: { ...field.stats.shots },
      // 대본 시작 뒤 시각, 장 간격, 드로우콜, 새 프로그램, 작업과 촬영 여부, 그린 콜백·전투 갱신·표시 시간.
      trace: frames.map(row => [row.t, row.gap, row.calls, row.links, row.task === '전투' ? '' : row.task,
        Number(row.picture), row.work, round(row.update), round(row.show)]) };
    await tell('stress-fight', result);
    return result;
  }

  function scenes(scenario) {
    const full = { mixed: true, skills: true, escort: true, move: true, crowded: true, seconds: 121 };
    if (scenario === 'mix') return [{ ...full, label: 'city', place: '을지로3가', pack: 0 }];
    if (scenario === 'shared') return [{ ...full, label: 'shared', shared: true, move: false, place: '을지로3가', pack: 0 }];
    if (scenario === 'river') return [{ ...full, label: 'river', place: '한강공원', pack: 1 }];
    if (scenario === 'check') return [{ ...full, label: 'check', seconds: 46, pack: 0 }];
    if (scenario === 'reference') return [
      { label: 'wave', seconds: 16 }, { label: 'camera', move: true, seconds: 20 },
      { label: 'guns-a', pack: 0, seconds: 18 }, { label: 'guns-b', pack: 1, seconds: 18 },
      { label: 'skill', skills: true, seconds: 18 }, { label: 'escort', escort: true, seconds: 18 },
    ];
    throw new Error('없는 동시 시험 ' + scenario);
  }

  function verdict(scenario, runs, catalog, settings) {
    const faults = [];
    const demand = (ok, reason) => { if (!ok) faults.push(reason); };
    for (const run of runs) {
      const { label, fire, controls, stats: s, watch, total } = run;
      const live = (n, name) => demand(n > 0, label + ' ' + name + ' 0회');
      demand(!run.errors.length && !run.contextLost, label + ' 실행 오류 또는 그래픽 컨텍스트 손실');
      demand(!run.vanished.length, label + ' 화면에서 유닛 사라짐');
      demand(total.frames && total.calls > 0, label + ' 그린 장 없음');
      if (scenario === 'reference') {
        for (const id of run.mounted) live(fire[id], id);
        if (label === 'skill') for (const name of catalog.strikes) if (name !== 'escortDeploy') live(s[name], name);
        if (label === 'escort') live(s.sent, '호위 투입');
        if (label === 'camera') for (const id of run.cameras) live(controls[id], id);
        continue;
      }
      for (const id of ['main', 'pod', ...run.mounted]) live(fire[id], id);
      for (const name of catalog.strikes) live(s[name], name);
      live(s.kills, '격파'); live(s.buildings, '건물 붕괴'); live(s.played, '효과음');
      demand(run.mounted.length === 5 && new Set(run.mounted).size === 5, label + ' 부포 다섯 자리 미확인');
      demand(watch.maxEscorts === 4 && s.sent >= 4, label + ' 호위 네 대 미확인');
      if (s.lostEscort) demand(s.sent >= 4 + s.lostEscort, label + ' 호위 재투입 누락');
      demand(watch.maxWave >= 6 && watch.fullFrames > 0, label + ' 6단계 지상·공중 혼합 20기와 호위 네 대 동시 장면 없음');
      if (label === 'again') continue;
      if (label === 'shared') {
        demand(run.official?.passed && run.official.complete && run.official.rows?.every(row => row.count > 0), '웹 공통 극단시험 실패');
      } else {
        for (const id of [...run.cameras, 'spin', 'near', 'far', 'high', 'low', 'combined', 'mapOpen', 'mapClose', 'pause', 'resume', 'gunOpen', 'gunClose']) live(controls[id], id);
      }
      if (settings.minimize) live(controls.restored, '창 복귀');
      if (settings.capture) live(run.photos.filter(shot => shot.finished).length, '창 촬영');
      if (settings.files) {
        live(run.saving.length, '동기 저장');
        demand(run.saving.every(entry => entry.sync && entry.status === 204), label + ' 저장 실패');
      }
      demand(run.minutes.length >= 2 && total.seconds >= 120, label + ' 두 분 측정 미완료');
      demand(total.sixty && run.active.sixty && run.minutes.every(m => m.sixty), label + ' 60fps 유지 실패');
    }
    return faults;
  }

  // 앱 바깥에서는 환경에 맞는 창 복귀와 사진 함수를 선택해서 넘긴다. 없는 기능은 성공으로 세지 않는다.
  window.__lqStress = async function run(settings = {}) {
    const { scenario = 'mix', probe, files = false, minimize, capture, tell = async () => {} } = settings;
    const restore = [], saves = [], runs = [], consoleErrors = probe?.errors ?? [], begin = performance.now();
    const lostAt = probe?.lost ?? 0;
    let losses = 0;
    const lost = () => (probe?.lost ?? losses) - lostAt;
    if (!probe) {
      const report = event => consoleErrors.push(String(event.reason ?? event.message).slice(0, 300));
      const gone = () => losses++;
      const error = console.error;
      console.error = (...args) => { consoleErrors.push(args.join(' ').slice(0, 300)); error.apply(console, args); };
      addEventListener('webglcontextlost', gone, true);
      addEventListener('error', report); addEventListener('unhandledrejection', report);
      restore.push(() => {
        console.error = error;
        removeEventListener('webglcontextlost', gone, true);
        removeEventListener('error', report); removeEventListener('unhandledrejection', report);
      });
    }
    try {
      const gl = countGL(probe, restore), clock = () => performance.now();
      observe(saves, clock, restore);
      const sounds = listen(clock, restore);
      const meter = { tell, capture, minimize, gl, saves, consoleErrors, lost, sounds };
      await until('디버그 치트 전투', battleReady, 120);
      const catalog = cheat().catalog();
      await tell('battle', { scenario, catalog, gameStress: typeof cheat().runStress === 'function', files });
      let resortie;
      for (const part of scenes(scenario)) runs.push(await fight(part, meter));
      if (scenario === 'river') {
        resortie = await again();
        await tell('resortie', resortie);
        runs.push(await fight({ label: 'again', seconds: 21, pack: 0, mixed: false, skills: true, escort: true, move: true, crowded: true }, meter));
        await capture?.('again');
      }
      await tell('aged', { secondsInPage: round((performance.now() - begin) / 1000) });
      const faults = verdict(scenario, runs, catalog, settings);
      if (lost() || consoleErrors.length || cheat().state().errors.length) faults.push('콘솔 또는 그래픽 컨텍스트 오류');
      const result = { scenario, faults, controls: { photos: Boolean(capture), minimize: Boolean(minimize), files },
        catalog, resortie, sound: sounds.events, errors: consoleErrors.slice(), lost: lost() };
      await tell('stress-end', result);
      return { ...result, runs };
    } finally { for (const cleanup of restore.reverse()) cleanup(); }
  };
  window.__lqStress.summary = summary;
  window.__lqStress.verdict = verdict;
  const probe = window.__probe;
  if (probe?.stress) probe.run(async () => {
    const results = await window.__lqStress({ ...probe.stress, probe, tell: probe.tell,
      capture: probe.ask && (name => probe.ask('snapshot/' + name)),
      minimize: probe.stress.files && probe.ask ? () => probe.ask('minimize-and-return') : undefined });
    if (results.faults.length) throw new Error(results.faults.join(', '));
  });
})();
