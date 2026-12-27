// 정본: [들이받기와 무너짐](../../../design/BATTLE-CANON.md#들이받기와-무너짐)
// 떼어 낸 층 묶음이 내려앉는 동안. 무너지는 건물의 기록은 여기서만 쥐고, 다 무너지면 건물 기록의 상태를 `ruined` 로 바꾼다.
import * as THREE from 'three';
import { ReusePool } from '../../../game-mode/src/reuse-pool.js';
import { audio } from '../../../game-mode/src/audio/index.js';
import { field } from '../../../game-mode/src/field/hook.js';
import { late } from '../../../game-mode/src/late.js';
import { churn, crunch, seep, shed, smoulder, surge } from './crumble-dust.js';
import { clamp, r, spread } from './crumble-outline.js';
import { highPose, highTake, lookPicker, lowPose, lowWaits, takes, turns } from './fall-takes.js';

const fallRoom = 256;   // 함께 무너지고 연기를 내는 건물. 32초에 126채를 무너뜨린 계측의 두 배다

export function buildingFalls() {
  const falls = [], tip = new THREE.Quaternion(), twist = new THREE.Quaternion(), axis = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  // 무너짐 기록과 그 안의 층(한 채에 많아야 7층의 두 쪽)은 처음에 잡아 돌려 쓴다.
  const fallStock = new ReusePool(fallRoom, () => ({
    b: null, frame: null, parts: [], lobes: [0, 0, 0], lobed: false, side: [0, 0],
    stock: Array.from({ length: 14 }, () => ({ grp: null, far: false, localY: 0, h: 0, origMats: null })),
    first: 0, low: false, tall: false, take: 0, hand: 1, table: 0, v: 0, age: 0, floor: 0, pile: 0, dust: 0, smoke: 0, seep: 0, open: 0, ruin: false, ended: 0,
  }), oldest => forget(falls.indexOf(oldest)));
  const pickLook = lookPicker();
  /** 순서를 지키며 무너짐 하나를 빼고 기록을 돌려놓는다. */
  function forget(index) {
    const f = falls[index];
    falls.copyWithin(index, index + 1);
    falls.pop();
    empty(f);
  }
  function empty(f) {
    f.b = f.frame = null;
    f.parts.length = 0;
    for (let i = 0; i < f.stock.length; i++) f.stock[i].grp = f.stock[i].origMats = null;
    fallStock.release(f);
  }
  /** 여러 채가 함께 무너지면 먼지를 나눠 쓴다. */
  const falling = () => { let n = 0; for (let i = 0; i < falls.length; i++) if (!falls[i].ended) n++; return n; };
  const shared = () => 1 / Math.sqrt(Math.max(1, falling()));
  /** 무너지기 시작한다. 층 묶음은 떼어 낼 때 잘라 두었다(ruins.js). */
  function crash(b, hit) {
    const [px, pz] = b.push ?? [1, 0], tall = b.h >= 40, low = !b.isTall;
    b.fellAt = field.clock;
    // 속을 채우던 심은 층과 함께 내려앉지 않는다. 두면 지붕을 뚫고 회색 상자로 선다.
    if (b.coreMesh) b.coreMesh.visible = false;
    audio.playBuildingCollapse(b.isTall);
    field.shock?.(b.x, b.z, .8);
    late.camShake = Math.min(.65, late.camShake + .2);
    for (let t = 0; t < b.tiers.length; t++) {
      const { grp } = b.tiers[t], pieces = grp.userData.cuts ?? grp.children;
      for (let i = 0; i < pieces.length; i++) if (pieces[i].userData.torn) pieces[i].visible = true;
    }
    const f = fallStock.dequeue(), { parts } = f, look = pickLook(r()), take = f.take = look % takes, hand = f.hand = look < takes ? 1 : -1;
    parts.length = 0;
    for (let i = 0; i < b.tiers.length; i++) {
      const tier = b.tiers[i], part = f.stock[i];
      part.grp = tier.grp; part.far = tier.far; part.localY = tier.localY; part.h = tier.h; part.origMats = tier.origMats;
      part.y = tier.localY; part.crushed = 0; part.dx = 0; part.dz = 0; part.lean = 0; part.yaw = 0;
      part.wait = tier.far ? lowWaits[take] : 0;
      part.done = part.burst = part.half = false; part.v = part.drop = part.top = undefined;
      // 낮은 층부터. 높이가 같으면 떼어 낸 차례를 지킨다.
      let to = parts.length;
      parts.push(part);
      while (to && parts[to - 1].localY > part.localY) { parts[to] = parts[to - 1]; to--; }
      parts[to] = part;
    }
    // 40m 이상도 한 덩이면 바닥부터 무너진다. 떼어 낼 층이 없으면 곧바로 잔해가 드러난다.
    let first = 0;
    if (tall && parts.length > 1) {
      let at = 0;
      while (at < parts.length && parts[at].localY < b.h * .3) at++;
      first = Math.max(1, at === parts.length ? -1 : at);
    }
    const pile = parts[first]?.localY ?? 0;
    f.b = b; f.frame = b.frame; f.first = first; f.low = low; f.tall = tall; f.v = low ? 1.2 : .6; f.floor = first; f.pile = pile;
    // 맞은 쪽에서 벌마다 정한 만큼 왼쪽이나 오른쪽으로 틀어 넘어간다.
    const turn = turns[take] * hand, c = Math.cos(turn), s = Math.sin(turn);
    f.side[0] = pz * s - px * c; f.side[1] = -px * s - pz * c;
    f.table = low ? 0 : highTake(tall, parts.length, first, (b.h - (parts[0]?.localY ?? 0)) / Math.max(1, parts.length), take);
    f.age = f.dust = f.smoke = f.seep = f.open = f.ended = 0;
    f.ruin = f.lobed = false;
    falls.push(f);
    if (hit) for (let i = 0; i < 14; i++) field.puff(hit.x + spread(2), hit.y + spread(2), hit.z + spread(2), spread(16), 3 + r() * 8, spread(16), .34, .08, .5 + r() * .6, 1, 1, true);
    shed(b, 14, 60, .8);
    crunch(b, shared(), b.baseY + pile + .6, .55);
  }
  /** 한 덩이를 제자리에 놓는다. 눌린 만큼 낮아지고, 맞은 쪽으로 기울며 밀려난다. */
  function pose(f, part, bottom) {
    const { grp, h } = part, left = Math.max(.06, 1 - part.crushed);
    part.y = bottom;
    part.top = bottom + h * left;
    if (f.frame && f.frame.owner !== f.b) return;
    axis.set(f.side[1], 0, -f.side[0]);
    grp.quaternion.copy(tip.setFromAxisAngle(axis, part.lean)).multiply(twist.setFromAxisAngle(up, part.yaw * f.hand));
    grp.scale.set(1 + part.crushed * .05, left, 1 + part.crushed * .05);
    grp.position.set(part.dx, bottom, part.dz);
  }
  const finish = (f, part) => { part.done = true; if (!f.frame || f.frame.owner === f.b) part.grp.visible = false; };
  /** 낮은 건물: 맞은 쪽 절반이 먼저 꺾여 주저앉고, 나머지 절반이 따라 넘어온다. */
  function lowFall(f, dt) {
    let all = true, nearTop = 0, farTop = 0;
    for (let i = 0; i < f.parts.length; i++) {
      const part = f.parts[i];
      if (part.done) continue;
      all = false;
      part.wait -= dt;
      if (part.wait > 0) { part.dx = spread(.1); part.dz = spread(.1); pose(f, part, part.y); continue; }
      lowPose(f.take, part, -part.wait, f.side);
      part.v = (part.v ?? .8) + 9.5 * dt;
      part.drop = (part.drop ?? 0) + part.v * dt;
      const under = part.far ? farTop : nearTop, bottom = Math.max(under, part.localY - part.drop), top = part.localY + part.h - part.drop;
      part.crushed = clamp(1 - (top - bottom) / part.h, part.crushed, .94);
      pose(f, part, bottom);
      const reached = bottom + part.h * (1 - part.crushed) * .8;
      if (part.far) farTop = reached; else nearTop = reached;
      if (part.crushed > .34 && !part.burst) { part.burst = true; crunch(f.b, shared(), f.b.baseY + bottom + 1, .75); }
      if (part.crushed >= .9) finish(f, part);
    }
    return all;
  }
  /** 중간·높은 건물: 한 층 묶음씩 눌려 앉고 위가 맞은 쪽으로 기운 채 따라 내려온다. 층이 눌릴 때마다 잠깐 걸렸다가 다시 빨라진다. */
  function highFall(f, dt) {
    const { parts, b } = f, at = parts[f.floor];
    if (!at) {
      // 꺾인 자리 아래에 남은 층이 마지막으로 눌린다.
      let index = parts.length - 1;
      while (index >= 0 && parts[index].done) index--;
      const left = parts[index];
      if (!left) return true;
      f.v = Math.min(22, f.v + 8 * dt);
      left.crushed = clamp(left.crushed + f.v * dt / left.h, 0, .94);
      highPose(f.table, parts.length, parts.length - 1 - index, left.crushed, index, left, f.side);
      pose(f, left, left.localY);
      if (left.crushed >= .9) { crunch(b, shared(), b.baseY + left.localY + 1, .8); finish(f, left); f.v *= .6; }
      return false;
    }
    f.v = Math.min(26, f.v + (f.tall ? 7.2 : 7.8) * dt);
    const step = f.v * dt;
    at.crushed = clamp(at.crushed + step / at.h, 0, .94);
    if (!at.half && at.crushed > .4) { at.half = true; crunch(b, shared(), b.baseY + f.pile + 1, .6, at); }
    seep(f, shared(), at, dt);
    let bottom = f.pile;
    for (let i = f.floor; i < parts.length; i++) {
      const part = parts[i];
      highPose(f.table, parts.length, f.floor - f.first, at.crushed, i, part, f.side);
      pose(f, part, bottom);
      bottom = part.top - .05;
    }
    if (at.crushed >= .9) { crunch(b, shared(), b.baseY + f.pile + 1, .9, at); surge(f, shared(), .6); finish(f, at); f.floor++; f.pile += at.h * .06; f.v *= .55; }
    return false;
  }
  /** 남은 층을 숨기고 잔해를 세운다. */
  function layDown(f) {
    for (let p = 0; p < f.parts.length; p++) if (!f.parts[p].done) finish(f, f.parts[p]);
    if (!f.ruin) { f.ruin = true; f.b.rubbleMesh = field.rubble(f.b); }
  }
  /** 무너짐에 주는 가장 긴 시간(초). 높은 건물은 층이 초속 26m까지 눌리며 130m는 8.8초, 333m는 15.8초, 555m는 24초에 다 앉는다. */
  const longest = b => Math.max(9, 6 + b.h * .04);
  function settle(dt) {
    for (let i = falls.length - 1; i >= 0; i--) {
      const f = falls[i], { b } = f;
      f.age += dt;
      if (!f.ended) {
        const over = f.low ? lowFall(f, dt) : highFall(f, dt);
        let finished = 0;
        for (let p = 0; p < f.parts.length; p++) if (f.parts[p].done) finished++;
        const done = f.parts.length ? finished / f.parts.length : 1;
        // 첫 층이 다 눌리면 먼지 속에서 잔해가 드러난다.
        if (!f.ruin && (done > (f.low ? .45 : .6) || over)) { f.ruin = true; b.rubbleMesh = field.rubble(b); field.shade(); }
        churn(f, dt, done);
        if (over || f.age > longest(b)) { if (!over) layDown(f); surge(f, shared(), f.low ? .6 : 1); f.ended = field.clock; b.state = 'ruined'; b.fellAt = field.clock; field.shade(); }
      } else {
        smoulder(f, shared(), dt);
        if (field.clock - f.ended > 7) forget(i);
      }
    }
  }
  /** 조각이 닫힌 건물의 무너짐을 바로 끝낸다. 남기면 닫힌 조각에 잔해를 세우고, 조각의 자료를 기록이 붙든다. */
  function endOne(b) {
    for (let i = falls.length - 1; i >= 0; i--) if (falls[i].b === b) forget(i);
    if (b.state === 'collapsing') { b.state = 'ruined'; b.fellAt = field.clock; }
  }
  /** 탐색으로 나갈 때 무너지던 건물을 마저 내려놓는다. 층은 숨고 잔해가 드러난다. */
  function endAll() {
    for (let i = 0; i < falls.length; i++) {
      const f = falls[i], { b } = f;
      if (f.ended) continue;
      layDown(f);
      f.ended = b.fellAt = field.clock;
      b.state = 'ruined';
    }
  }
  function clear() { while (falls.length) empty(falls.pop()); }

  return { crash, settle, falling, endOne, endAll, clear, counts: () => fallStock.counts() };
}
