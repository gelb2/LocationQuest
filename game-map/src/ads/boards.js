// 정본: [지상 광고판 모형](../../../SKY-ADS-CANON.md#지상-광고판-모형) · [광고판 파괴와 다시 걸기](../../../SKY-ADS-CANON.md#광고판-파괴와-다시-걸기)
// 지상 광고판의 상태: 자리마다 판 행렬·그림·버티는 힘·노출 시간을 배열에 두고, 둘레의 판을 고르고, 포탄이 판을 지나는지 보고, 떨어지는 판을 움직인다.
// THREE 없는 계산이라 node 시험에서도 돈다. 로딩이 끝난 뒤에는 배열과 풀을 다시 쓰고 새로 만들지 않는다.
import { ReusePool } from '../../../game-mode/src/reuse-pool.js';
import { limits, meets } from './exposure.js';
import { flat, isFace, poseOf, tether } from './sites.js';

export const standing = 0, falling = 1, gone = 2;
const cell = 64, span = 8192, gravity = 9.81;
/** 부서진 판을 원래 자리에 다시 거는 때(초)와 보는 사람까지의 거리(m). `reach`: 옮겨 걸 판을 찾고, 카메라 앞을 화면에 보이는 것으로 치는 거리(m). */
export const rehang = Object.freeze({ seconds: 60, away: 80, reach: 320 });

/** 판을 그리는 거리(m). 긴 변이 세로 1,040픽셀 화면에서 약 13픽셀이 되는 거리이고, 정류장 광고는 250m까지 그린다. */
export const near = 900;
export const reachOf = ([w, h]) => Math.min(2500, Math.max(250, 75 * Math.max(w, h)));

const key = (x, z) => (Math.floor(x / cell) + span / 2) * span + Math.floor(z / cell) + span / 2;

/**
 * `sites`: readSites의 결과. `middle(tile)`: 조각 가운데의 장면 좌표. `art(site, i)`: 그 자리에 걸 광고주 번호. 자리 차례대로 한 번씩 부른다.
 * `strength`: 판이 버티는 건물 피해.
 */
export function boardField(sites, middle, art, { strength = 155, falls = 32, later = false } = {}) {
  const n = sites.length, pose = new Float32Array(n * 16), half = new Float32Array(n * 2), hp = new Float32Array(n).fill(strength);
  const state = new Uint8Array(n), layer = new Uint8Array(n), home = new Uint8Array(n), partner = new Int32Array(n).fill(-1), lender = new Int32Array(n).fill(-1);
  const due = new Float64Array(n), since = new Float64Array(n).fill(-1), counted = new Uint8Array(n), issue = new Uint16Array(n), link = new Int32Array(n).fill(-1), blocked = new Uint8Array(n), drop = new Int32Array(n).fill(-1);
  const cells = new Map(), byBuilding = new Map(), wrapped = new Map(), broken = new Int32Array(n), reach = new Float32Array(n), tileOf = new Uint16Array(n), tileIds = [], tileNumber = new Map(), grand = [];
  let brokenCount = 0, version = 0, clock = 0;
  const push = (map, name, i) => { const list = map.get(name); if (list) list.push(i); else map.set(name, [i]); };
  function put(site, i) {
    const [mx, mz] = middle(site.tile);
    poseOf(site, mx, mz, pose, i * 16);
    half[i * 2] = site.size[0] / 2; half[i * 2 + 1] = site.size[1] / 2;
    home[i] = layer[i] = art(site, i);
    push(cells, key(pose[i * 16 + 12], pose[i * 16 + 14]), i);
    let tile = tileNumber.get(site.tile);
    if (tile === undefined) { tileNumber.set(site.tile, tile = tileIds.length); tileIds.push(site.tile); }
    tileOf[i] = tile;
    // 애드벌룬은 천보다 위의 풍선이 크게 보인다.
    reach[i] = site.kind === 'balloon' ? near : reachOf(site.size);
    if (reach[i] > near) grand.push(i);
    if (site.building) push(byBuilding, site.tile + ' ' + site.building, i);
    if (site.share) push(wrapped, site.source, i);
    // 두 면 판의 뒷면은 몸체를 가진 앞 판과 함께 떨어진다.
    if (isFace(site.kind)) { link[i] = i - 1; link[i - 1] = i; }
  }
  /** `from`부터 `to` 앞까지의 자리를 놓는다. 마지막 자리까지 놓으면 여러 벽을 감싼 전광판의 조각을 고리로 이어 함께 떨어지게 한다. */
  function lay(from = 0, to = n) {
    for (let i = from; i < Math.min(to, n); i++) put(sites[i], i);
    if (to < n) return;
    for (const list of wrapped.values()) list.forEach((i, k) => { link[i] = list[(k + 1) % list.length]; });
    wrapped.clear();
  }
  if (!later) lay();

  const pool = new ReusePool(falls, () => ({ board: -1, t: 0, height: 0, ground: 0, spin: 0 }), item => { if (item.board >= 0) land(item.board); });
  const active = [];
  function land(i) { state[i] = gone; drop[i] = -1; version++; }

  function resetExposure(i) { since[i] = -1; counted[i] = 0; issue[i]++; }
  /** 광고를 옮길 판: 가까운 멀쩡한 판 가운데 화면 밖에 있고 다른 광고를 넘겨받지 않은 것. */
  const inSight = (x, z) => { const { eye } = field, dx = x - eye.x, dz = z - eye.z; return dx * eye.aheadX + dz * eye.aheadZ > 0 && Math.hypot(dx, dz) < rehang.reach; };
  function heir(i) {
    const x = pose[i * 16 + 12], z = pose[i * 16 + 14], r = Math.ceil(rehang.reach / cell);
    let best = -1, least = rehang.reach;
    for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {
      const list = cells.get(key(x + a * cell, z + b * cell));
      if (list) for (let k = 0; k < list.length; k++) {
        const j = list[k];
        if (j === i || state[j] !== standing || lender[j] >= 0 || sites[j].kind === 'shelter' !== (sites[i].kind === 'shelter')) continue;
        const px = pose[j * 16 + 12], pz = pose[j * 16 + 14], d = Math.hypot(px - x, pz - z);
        if (d >= least || inSight(px, pz)) continue;
        least = d; best = j;
      }
    }
    return best;
  }
  function restoreOne(i) {
    const j = partner[i];
    if (j >= 0) { layer[j] = home[j]; lender[j] = partner[i] = -1; resetExposure(j); }
    state[i] = standing; hp[i] = strength; blocked[i] = 0; layer[i] = home[i];
    resetExposure(i);
  }

  const field = {
    count: n, sites, pose, half, state, layer, hp, active,
    get version() { return version; },
    get broken() { return brokenCount; },
    tileIds, tileOf, reach, lay,
    /** 보는 자리: 옮겨 걸 때 화면에 보이는 판을 피한다. */
    eye: { x: 0, z: 0, aheadX: 0, aheadZ: 1 },
    /** 카메라 둘레의 서 있거나 떨어지는 판을 `out`에 담고 수를 돌려준다. `ready[조각]`: 지도 조각이 섰는가. 다 담지 못하면 넘친 수를 `field.over`에 적는다. */
    over: 0,
    /** 마지막 `hit` 이 찾은 판의 선분 위 자리(0~1). */
    hitT: 0,
    around(x, z, ready, out) {
      let found = 0;
      field.over = 0;
      const r = Math.ceil(near / cell);
      const take = i => {
        if (state[i] === gone || !ready[tileOf[i]] || Math.hypot(pose[i * 16 + 12] - x, pose[i * 16 + 14] - z) > reach[i]) return;
        if (found < out.length) out[found++] = i; else field.over++;
      };
      for (let k = 0; k < grand.length; k++) take(grand[k]);
      for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {
        const list = cells.get(key(x + a * cell, z + b * cell));
        if (list) for (let k = 0; k < list.length; k++) if (reach[list[k]] <= near) take(list[k]);
      }
      return found;
    },
    /** 선분 a→b가 지나는 서 있는 판 가운데 가장 앞의 것. 없으면 −1. */
    hit(ax, ay, az, bx, by, bz) {
      let best = -1, first = 2;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const list = cells.get(key(bx + a * cell, bz + b * cell));
        if (list) for (let k = 0; k < list.length; k++) {
          const i = list[k], p = i * 16;
          if (state[i] !== standing) continue;
          const cx = pose[p + 12], cy = pose[p + 13], cz = pose[p + 14], nx = pose[p + 8], ny = pose[p + 9], nz = pose[p + 10];
          const za = (ax - cx) * nx + (ay - cy) * ny + (az - cz) * nz, zb = (bx - cx) * nx + (by - cy) * ny + (bz - cz) * nz;
          if (za > 0 === zb > 0) continue;
          const t = za / (za - zb);
          if (t >= first) continue;
          const dx = ax + (bx - ax) * t - cx, dy = ay + (by - ay) * t - cy, dz = az + (bz - az) * t - cz;
          if (Math.abs(dx * pose[p] + dy * pose[p + 1] + dz * pose[p + 2]) > half[i * 2] + .3 || Math.abs(dx * pose[p + 4] + dy * pose[p + 5] + dz * pose[p + 6]) > half[i * 2 + 1] + .3) continue;
          first = t; best = i;
        }
      }
      field.hitT = first;
      return best;
    },
    /** 피해를 준다. 이번에 부서졌으면 참. `height(x, z)`: 땅 높이. */
    damage(i, amount, height) {
      if (state[i] !== standing) return false;
      let j = i, broke = false;
      do {
        if (state[j] === standing) { hp[j] -= amount; if (hp[j] <= 0) { field.fell(j, height); broke = true; } }
        j = link[j];
      } while (j >= 0 && j !== i);
      return broke;
    },
    /** 판을 떨어뜨린다. 광고는 화면 밖의 가까운 판으로 옮긴다. */
    fell(i, height, buried = false) {
      if (state[i] !== standing) return;
      const p = i * 16, item = pool.dequeue();
      item.board = i; item.t = 0; item.height = pose[p + 13] - (flat(sites[i].kind) ? 0 : half[i * 2 + 1]);
      item.ground = height(pose[p + 12] + pose[p + 8] * 2, pose[p + 14] + pose[p + 10] * 2);
      item.spin = (i % 2 ? 1 : -1) * (.12 + i % 7 * .03);
      state[i] = falling; drop[i] = 1; hp[i] = 0; due[i] = clock + rehang.seconds; blocked[i] = buried ? 1 : 0;
      if (lender[i] >= 0) { partner[lender[i]] = -1; lender[i] = -1; layer[i] = home[i]; }
      broken[brokenCount++] = i;
      if (!active.includes(item)) active.push(item);
      const j = heir(i);
      if (j >= 0) { partner[i] = j; lender[j] = i; layer[j] = layer[i]; resetExposure(j); }
      version++;
    },
    /** 건물이 무너졌다. 그 건물의 판을 모두 떨어뜨리고 전투를 되돌릴 때까지 비운다. 떨어뜨린 수를 돌려준다. */
    collapse(tile, building, height) {
      const list = byBuilding.get(tile + ' ' + building);
      let count = 0;
      if (list) for (let k = 0; k < list.length; k++) {
        if (state[list[k]] === standing) { field.fell(list[k], height, true); count++; } else blocked[list[k]] = 1;
      }
      return count;
    },
    /** 떨어지는 판과 다시 걸 판을 한 걸음 옮긴다. `x`·`z`는 보는 사람(전차)의 자리다. 땅에 닿은 판은 `landed`, 다시 건 판은 `hung` 에 알린다. */
    step(dt, x, z, landed, hung) {
      clock += dt;
      for (let k = active.length - 1; k >= 0; k--) {
        const item = active[k];
        item.t += dt;
        if (state[item.board] === falling && item.height - gravity * item.t * item.t / 2 > item.ground) continue;
        if (state[item.board] === falling) { land(item.board); landed?.(item.board, item.ground); }
        item.board = -1;
        pool.release(item);
        active[k] = active[active.length - 1]; active.length--;
      }
      for (let k = brokenCount - 1; k >= 0; k--) {
        const i = broken[k], p = i * 16;
        if (state[i] !== gone || blocked[i] || clock < due[i] || Math.hypot(pose[p + 12] - x, pose[p + 14] - z) < rehang.away || inSight(pose[p + 12], pose[p + 14])) continue;
        restoreOne(i);
        broken[k] = broken[--brokenCount];
        version++;
        hung?.(i);
      }
    },
    /** 떨어지는 판의 지금 행렬(크기 없음). 벽에서 떨어져 나와 앞으로 넘어간다. */
    fallPose(item, out) {
      const p = item.board * 16, turn = Math.min(1.35, item.t * item.t * .9), c = Math.cos(turn), s = Math.sin(turn), roll = Math.sin(Math.min(1, item.t) * item.spin), fallen = gravity * item.t * item.t / 2;
      for (let k = 0; k < 3; k++) {
        const right = pose[p + k], up = pose[p + 4 + k], front = pose[p + 8 + k];
        out[k] = right + up * roll;
        out[4 + k] = up * c + front * s - right * roll;
        out[8 + k] = front * c - up * s;
        out[12 + k] = pose[p + 12 + k] + front * Math.min(3, item.t * 2.5) - (k === 1 ? fallen : 0);
      }
      out[3] = out[7] = out[11] = 0; out[15] = 1;
      return out;
    },
    /** 애드벌룬이 옥상에 맨 자리를 축으로 바람에 기운다. 기울기는 3도 안이다. 서 있지 않으면 거짓이다. */
    sway(i, seconds) {
      if (state[i] !== standing) return false;
      const { at: [, y], facing, size: [, h] } = sites[i], p = i * 16, long = h / 2 + tether;
      const a = .035 * Math.sin(seconds * .5 + i) + .015 * Math.sin(seconds * 1.1 + i * 2), b = .03 * Math.sin(seconds * .37 + i * 3), c = Math.cos(facing), s = Math.sin(facing);
      const baseX = pose[p + 12] - pose[p + 4] * long, baseZ = pose[p + 14] - pose[p + 6] * long;
      pose[p] = c; pose[p + 1] = -a; pose[p + 2] = -s;
      pose[p + 4] = c * a + s * b; pose[p + 6] = -s * a + c * b;
      pose[p + 9] = -b;
      pose[p + 12] = baseX + pose[p + 4] * long; pose[p + 13] = y; pose[p + 14] = baseZ + pose[p + 6] * long;
      return true;
    },
    /** 떨어지던 판을 모두 바로 땅에 내린다. */
    settle() {
      for (const item of active) { land(item.board); item.board = -1; pool.release(item); }
      active.length = 0;
    },
    /** 전투를 되돌린다. 모든 판이 제자리와 제 그림으로 돌아온다. */
    restore() {
      for (let k = 0; k < brokenCount; k++) restoreOne(broken[k]);
      for (const item of active) { item.board = -1; pool.release(item); }
      active.length = brokenCount = 0;
      version++;
    },
    counted: i => counted[i] === 1,
    lost(i) { since[i] = -1; },
    /** 노출 한 번의 판정. 기준을 `movingMs` 연속으로 채운 순간에만 참이다. */
    expose(i, now, measurement, visible) {
      if (!visible || !meets(measurement)) { since[i] = -1; return false; }
      if (since[i] < 0) since[i] = now;
      if (counted[i] || now - since[i] < limits.movingMs) return false;
      counted[i] = 1;
      return true;
    },
    held: (i, now) => since[i] < 0 ? 0 : now - since[i],
    token: i => `test-${home[i] === layer[i] ? i : lender[i]}-${issue[i]}`,
    moved: i => partner[i],
    creativeSite: i => lender[i] >= 0 ? lender[i] : i,
    pools: () => pool.counts(),
  };
  return field;
}
