// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
// 무너진 건물 가운데 어느 것에 잔해를 놓을지 고른다. 조각의 자리는 늘리지 않고, 모자라면 전차에서 먼 잔해를 거둬 가까운 건물에 준다.
// 자리를 못 받은 건물은 적어 두었다가 전차가 다가가면 놓는다.
import { field } from '../../../game-mode/src/field/hook.js';
import { tankRoot } from '../../../game-mode/src/tank/hull.js';
import { releaseCuts, roomFor } from './cut.js';

/** 건물 한 채의 잔해가 쓰는 가장 많은 조각. 잔해 자리는 이 수의 `siteLimit` 배다(ruin-rubble.js). */
export const siteMost = 150, siteLimit = 96;
/** 달리는 동안에는 이만큼(m) 더 가까울 때만 자리를 바꾼다. 같은 거리의 두 채가 번갈아 놓이지 않는다. */
const nearerBy = 30;
/** 막 무너진 건물은 이 시간(초) 동안 거두지 않는다. 떼어 낸 층을 아직 치우는 중이다. */
const settling = 5;

/** `rubble` 은 잔해(ruin-rubble.js), `regrow(b, walls)` 는 한 채의 잔해를 놓는 일이다. */
export function ruinLayer(rubble, regrow) {
  const { bank } = rubble;
  const fresh = [];   // 조각은 섰고 잔해는 아직 놓지 않은 건물
  const short = [];   // 잔해(`rubbleMesh`)나 벽(`unwalled`)의 자리를 못 받은 건물
  let stamp = 0;
  const away = (b, x, z) => (b.x - x) * (b.x - x) + (b.z - z) * (b.z - z);
  const nearer = (b, other, x, z, margin) => Math.sqrt(away(b, x, z)) + margin < Math.sqrt(away(other, x, z));
  function wait(b) { if (!short.includes(b)) short.push(b); }

  /** 잔해가 놓인 건물 가운데 가장 먼 것(거리가 같으면 오래된 것). `size` 를 주면 그만한 벽 칸을 쥔 것만 본다. */
  function farthest(x, z, size = 0) {
    let found, most = -1, oldest = Infinity;
    for (const tile of field.tiles.values()) for (const b of tile.houses ?? []) {
      if (b.state !== 'ruined' || !b.rubbleMesh || field.clock - b.fellAt < settling) continue;
      const { scraps, cuts } = b.rubbleMesh.userData;
      if (size ? !cuts.some(mesh => mesh.geometry.userData.room >= size) : !scraps.length) continue;
      const d = away(b, x, z), age = b.laidSeq ?? 0;
      if (d > most || d === most && age < oldest) { most = d; oldest = age; found = b; }
    }
    return found;
  }
  /** 한 채 몫의 조각 자리를 비운다. `b` 를 주면 그보다 먼 잔해만 거둔다. */
  function seat(x, z, b, margin = 0) {
    while (field.groundParts.spare() < siteMost) {
      const far = farthest(x, z);
      if (!far || b && !nearer(b, far, x, z, margin)) return false;
      rubble.clear(far);
      far.rubbleMesh = null;
      wait(far);
    }
    return true;
  }
  /** 남은 벽이 들어갈 칸을 비운다. */
  function seatWalls(x, z, b, margin = 0, falling = false) {
    const count = rubble.wallSize(b);
    const size = bank ? bank.slotsFor(count) : roomFor('wall', count);
    while (size > 0) {
      if (bank ? bank.spare() >= size : roomFor('wall', size, true)) return true;
      const far = farthest(x, z, bank ? 1 : size);
      if (!far || !falling && !nearer(b, far, x, z, margin)) return false;
      if (bank) bank.release(far.rubbleMesh.userData);
      else releaseCuts(far.rubbleMesh.userData);
      far.unwalled = true;
      wait(far);
    }
    return true;
  }
  function lay(b, x, z, margin) {
    if (!seat(x, z, b, margin)) return false;
    b.unwalled = !seatWalls(x, z, b, margin);
    b.laidSeq = ++stamp;
    regrow(b, !b.unwalled);
    if (b.unwalled) wait(b);
    return true;
  }
  return {
    open(b) { fresh.push(b); },
    /** 새로 선 조각의 잔해를 놓는다. 자리가 모자라면 (x, z)에서 가까운 것부터 놓는다. */
    lay(x, z) {
      let easy = field.groundParts && field.groundParts.spare() >= fresh.length * siteMost;
      if (easy && bank) {
        let free = bank.spare();
        for (const b of fresh) if ((free -= bank.slotsFor(rubble.wallSize(b))) < 0) { easy = false; break; }
      } else if (easy) easy = roomFor('wall', 1, true) >= fresh.length;
      if (easy) for (const b of fresh) { b.unwalled = false; b.laidSeq = ++stamp; regrow(b, true); }
      else {
        fresh.sort((a, b) => away(a, x, z) - away(b, x, z));
        let full = false;
        for (const b of fresh) if (full ||= !lay(b, x, z, 0)) wait(b);
      }
      fresh.length = 0;
    },
    /** 막 무너진 건물은 언제나 잔해를 받는다. */
    fell(b) {
      const { x, z } = tankRoot.position;
      seat(x, z);
      b.unwalled = Boolean(bank) && !seatWalls(x, z, b, 0, true);
      b.laidSeq = ++stamp;
      if (b.unwalled) wait(b);
      return rubble.build(b, !b.unwalled);
    },
    /** 달리는 동안 자리를 못 받은 건물 가운데 가까운 한 채씩 놓는다. 한 번 부를 때 한 채다. */
    tend(x, z) {
      let bare, plain;
      for (let i = short.length - 1; i >= 0; i--) {
        const b = short[i];
        if (b.state !== 'ruined' || b.tile.state === 'gone' || b.rubbleMesh && !b.unwalled) { short[i] = short[short.length - 1]; short.length--; continue; }
        if (!b.rubbleMesh) { if (!bare || away(b, x, z) < away(bare, x, z)) bare = b; }
        else if (!plain || away(b, x, z) < away(plain, x, z)) plain = b;
      }
      if (bare && lay(bare, x, z, nearerBy)) return;
      if (!plain || !seatWalls(x, z, plain, nearerBy)) return;
      rubble.clear(plain);
      plain.rubbleMesh = null;
      plain.unwalled = false;
      plain.laidSeq = ++stamp;
      regrow(plain, true);
    },
    forget() { fresh.length = short.length = 0; },
    waiting: () => short.length,
  };
}
