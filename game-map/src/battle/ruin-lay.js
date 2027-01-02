// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
// 무너진 건물 가운데 어느 것에 잔해를 놓을지 고른다. 조각의 자리는 늘리지 않고, 모자라면 전차에서 먼 잔해를 거둬 가까운 건물에 준다.
// 자리를 못 받은 건물은 적어 두었다가 전차가 다가가면 놓는다.
import { field } from '../../../game-mode/src/field/hook.js';
import { tankRoot } from '../../../game-mode/src/tank/hull.js';
import { roomFor } from './cut.js';

/** 건물 한 채의 잔해가 쓰는 가장 많은 조각. 잔해 자리는 이 수의 `siteLimit` 배다(ruin-rubble.js). */
export const siteMost = 150, siteLimit = 96;
/** 달리는 동안에는 이만큼(m) 더 가까울 때만 자리를 바꾼다. 같은 거리의 두 채가 번갈아 놓이지 않는다. */
const nearerBy = 30;
/** 막 무너진 건물은 이 시간(초) 동안 거두지 않는다. 떼어 낸 층을 아직 치우는 중이다. */
const settling = 5;
/** 막 무너진 건물에 자리를 줄 때, 이만큼(m) 밖의 화면에 안 드는 잔해를 먼저 거둔다. */
const unwatched = 45;
/** 화면에 드는 잔해는 이 거리(m) 안에서 거두지 않는다. 벽 칸이 모자라 달리는 동안 자리를 바꿀 때도 이 안의 것은 두고 본다. */
const kept = 150;

/** 잔해가 놓인 건물의 목록이다. ruin-rubble.js 의 `build` 와 `clear` 만 고친다. 목록의 차례에는 뜻이 없고 `turn` 은 고칠 때마다 는다. */
export function laidRuins() {
  const list = [];
  return {
    list, turn: 0,
    enter(b) { if (!list.includes(b)) list.push(b); this.turn++; },
    leave(b) {
      const at = list.indexOf(b);
      this.turn++;
      if (at < 0) return;
      list[at] = list[list.length - 1];
      list.length--;
    },
  };
}

/** `rubble` 은 잔해(ruin-rubble.js), `regrow(b)` 는 한 채의 잔해를 놓는 일, `sees(b)` 는 화면에 드는지다.
 * 남은 벽과 뼈대는 언제나 함께 놓고 함께 거둔다. 둘이 다 들어갈 수 없으면 아무것도 거두지 않고 그 건물은 기다린다. */
export function ruinLayer(rubble, regrow, sees = () => false) {
  const { bank } = rubble;
  const fresh = [];   // 조각은 섰고 잔해는 아직 놓지 않은 건물
  const short = [];   // 자리를 못 받은 건물
  const picked = [];  // 이번에 거둘 잔해
  const need = new Int32Array(3);        // 벽 칸의 크기, 모자란 조각, 모자란 벽 칸
  const refusal = new Float64Array(5);   // 거절된 때의 x, z, 모자란 조각, 모자란 벽 칸, 잔해 목록의 turn
  let stamp = 0, refusedOne;
  const away = (b, x, z) => (b.x - x) * (b.x - x) + (b.z - z) * (b.z - z);
  const nearer = (b, other, x, z, margin) => Math.sqrt(away(b, x, z)) + margin < Math.sqrt(away(other, x, z));
  function wait(b) { if (!short.includes(b)) short.push(b); }

  /** `far` 의 잔해를 거둬 `b` 에게 줄 수 있는지. `parts` 는 조각이 모자라는지다. */
  function may(far, x, z, b, margin, falling, parts) {
    if (far === b || far.state !== 'ruined' || !far.rubbleMesh || field.clock - far.fellAt < settling) return false;
    const d = away(far, x, z);
    if (sees(far) && (d <= kept * kept || !falling && !sees(b))) return false;
    // 막 무너진 건물도 둘레에서는 저보다 먼 것만 받는다. 나머지는 저보다 `margin` 넘게 먼 것만 받고, 벽 칸 때문이면 둘레 밖이어야 한다.
    return falling ? d > kept * kept || nearer(b, far, x, z, 0) : nearer(b, far, x, z, margin) && (parts || d > kept * kept);
  }
  const partsOf = ({ scraps }) => { let many = 0; for (let i = 0; i < scraps.length; i++) if (scraps[i]) many++; return many; };
  const slotsOf = ({ cuts }, size) => bank ? cuts.length : cuts.some(mesh => mesh.geometry.userData.room >= size) ? 1 : 0;
  /** 열린 조각의 건물인가. 닫힌 조각의 건물은 거두지 않는다. */
  const inOpenTile = ({ tile }) => field.tiles.get(tile.id) === tile;
  /** 열린 조각들을 차례로 훑을 때 `a` 가 `b` 보다 먼저 나오는지. */
  function before(a, b) {
    for (const tile of field.tiles.values()) {
      if (tile === a.tile) return tile !== b.tile || tile.houses.indexOf(a) < tile.houses.indexOf(b);
      if (tile === b.tile) return false;
    }
    return false;
  }
  /** 거둘 수 있는 것을 다 합쳐 모자란 조각(`parts`)과 벽 칸(`slots`)이 채워지는지. 한 번 훑는다. */
  function enough(x, z, b, margin, falling, size, parts, slots) {
    const short = parts > 0, { list } = rubble.laid;
    for (let i = 0; i < list.length; i++) {
      const far = list[i];
      if (!inOpenTile(far) || !may(far, x, z, b, margin, falling, short)) continue;
      parts -= partsOf(far.rubbleMesh.userData);
      slots -= slotsOf(far.rubbleMesh.userData, size);
      if (parts <= 0 && slots <= 0) return true;
    }
    return false;
  }
  /** 거둘 수 있고 모자란 것을 쥔 잔해 가운데 가장 먼 것(거리가 같으면 오래된 것). `falling` 이면 멀리 있고 화면에 안 드는 것이 먼저다. */
  function farthest(x, z, b, margin, falling, size, parts, slots) {
    let found, most = -1, oldest = Infinity, hidden, hiddenMost = unwatched * unwatched;
    const { list } = rubble.laid;
    for (let i = 0; i < list.length; i++) {
      const far = list[i];
      if (!inOpenTile(far) || !may(far, x, z, b, margin, falling, parts) || picked.includes(far)) continue;
      const data = far.rubbleMesh.userData;
      if (!(parts && partsOf(data)) && !(slots && slotsOf(data, size))) continue;
      const d = away(far, x, z), age = far.laidSeq ?? 0;
      // 거리가 같으면 조각과 건물의 차례에서 앞선 것이다.
      if (falling && (d > hiddenMost || d === hiddenMost && hidden && before(far, hidden)) && !sees(far)) { hiddenMost = d; hidden = far; }
      if (d > most || d === most && age < oldest) { most = d; oldest = age; found = far; }
    }
    return hidden ?? found;
  }
  /** 한 채의 잔해를 통째로 거둔다. 화면에 들던 것은 먼지를 내고, 화면에서 벗어날 때까지 다시 놓지 않는다. */
  function reclaim(far) {
    far.dropped = sees(far);
    if (far.dropped) field.floorDust?.(far.x, far.baseY + .5, far.z, Math.max(far.w, far.d) * .5, 24);
    rubble.clear(far);
    far.rubbleMesh = null;
    wait(far);
  }
  /** `b` 에게 모자란 것을 `need` 에 적는다. */
  function demand(b) {
    const count = rubble.wallSize(b);
    const size = bank ? bank.slotsFor(count) : roomFor('wall', count);
    need[0] = size;
    need[1] = siteMost - field.groundParts.spare();
    need[2] = bank ? size - bank.spare() : size > 0 && !roomFor('wall', size, true) ? 1 : 0;
  }
  /** 거절이 이번에도 틀림없는지. 같은 건물이고, 놓고 거둔 잔해가 없고, 전차가 2m 넘게 움직이지 않았고, 모자람이 줄지 않았을 때다. */
  function refused(b, x, z) {
    return b === refusedOne && rubble.laid.turn === refusal[4] && (x - refusal[0]) * (x - refusal[0]) + (z - refusal[1]) * (z - refusal[1]) < 4
      && need[1] >= refusal[2] && need[2] >= refusal[3];
  }
  /** 전차가 2m 안에서 움직이는 동안 거둘 수 있게 될 잔해를 넉넉히 다 합쳐도 모자라면 거절을 적는다. 전차와 잔해, 전차와 `b` 의 거리는 저마다 2m 아래로 바뀐다. */
  function refuse(b, x, z) {
    refusedOne = undefined;
    const { list, turn } = rubble.laid, floor = Math.sqrt(away(b, x, z)) + nearerBy - 4 - .001;
    let parts = need[1], slots = need[2];
    for (let i = 0; i < list.length; i++) {
      const far = list[i];
      if (!far.rubbleMesh) return;
      if (far === b || Math.sqrt(away(far, x, z)) <= floor) continue;
      parts -= partsOf(far.rubbleMesh.userData);
      slots -= slotsOf(far.rubbleMesh.userData, need[0]);
    }
    if (parts <= 0 && slots <= 0) return;
    refusedOne = b;
    refusal[0] = x; refusal[1] = z; refusal[2] = need[1]; refusal[3] = need[2]; refusal[4] = turn;
  }
  /** `b` 의 조각과 남은 벽이 들어갈 자리를 비운다. 둘을 다 채울 수 없으면 아무것도 거두지 않고 거짓이다. */
  function seat(x, z, b, margin, falling = false) {
    demand(b);
    const size = need[0];
    let parts = need[1], slots = need[2];
    if ((parts > 0 || slots > 0) && !enough(x, z, b, margin, falling, size, parts, slots)) return false;
    picked.length = 0;
    while (parts > 0 || slots > 0) {
      const far = farthest(x, z, b, margin, falling, size, parts > 0, slots > 0);
      if (!far) return false;
      picked.push(far);
      parts -= partsOf(far.rubbleMesh.userData);
      slots -= slotsOf(far.rubbleMesh.userData, size);
    }
    for (let i = 0; i < picked.length; i++) reclaim(picked[i]);
    return true;
  }
  function lay(b, x, z, margin) {
    if (!seat(x, z, b, margin)) return false;
    b.laidSeq = ++stamp;
    regrow(b);
    return true;
  }
  return {
    open(b) { b.dropped = false; fresh.push(b); },
    /** 새로 선 조각의 잔해를 놓는다. 자리가 모자라면 (x, z)에서 가까운 것부터 놓는다. */
    lay(x, z) {
      let easy = field.groundParts && field.groundParts.spare() >= fresh.length * siteMost;
      if (easy && bank) {
        let free = bank.spare();
        for (const b of fresh) if ((free -= bank.slotsFor(rubble.wallSize(b))) < 0) { easy = false; break; }
      } else if (easy) easy = roomFor('wall', 1, true) >= fresh.length;
      if (easy) for (const b of fresh) { b.laidSeq = ++stamp; regrow(b); }
      else {
        fresh.sort((a, b) => away(a, x, z) - away(b, x, z));
        let full = false;
        for (const b of fresh) if (full ||= !lay(b, x, z, 0)) wait(b);
      }
      fresh.length = 0;
    },
    /** 막 무너진 건물의 잔해. 자리를 낼 수 없으면 `null` 이고 `tend` 가 나중에 놓는다. */
    fell(b) {
      const { x, z } = tankRoot.position;
      if (!seat(x, z, b, 0, true)) { wait(b); return null; }
      b.laidSeq = ++stamp;
      return rubble.build(b);
    },
    /** 달리는 동안 자리를 못 받은 건물 가운데 가까운 한 채를 놓는다. */
    tend(x, z) {
      let next;
      for (let i = short.length - 1; i >= 0; i--) {
        const b = short[i];
        // 무너지는 중인 건물은 다 앉을 때까지 둔다.
        if (b.state === 'collapsing' && b.tile.state !== 'gone') continue;
        if (b.state !== 'ruined' || b.tile.state === 'gone' || b.rubbleMesh) { short[i] = short[short.length - 1]; short.length--; continue; }
        if (b.dropped && (b.dropped = sees(b))) continue;
        if (!next || away(b, x, z) < away(next, x, z)) next = b;
      }
      if (!next) return;
      demand(next);
      if (!refused(next, x, z) && !lay(next, x, z, nearerBy)) refuse(next, x, z);
    },
    forget() { fresh.length = short.length = 0; refusedOne = undefined; },
    waiting: () => short.length,
  };
}
