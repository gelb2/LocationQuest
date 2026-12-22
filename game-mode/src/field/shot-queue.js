// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
import { ReusePool } from '../reuse-pool.js';

// 시험실의 보조 무기 일제사격은 43건(22 + 3 + 3×6)이다. 5회와 주포 예약을 함께 담는다.
export const shotQueueSize = 256;

export function createShotQueue(size = shotQueueSize, timers = globalThis) {
  let serial = 0;
  function forget(slot) {
    if (slot.timer !== null) timers.clearTimeout(slot.timer);
    slot.timer = slot.run = slot.weapon = slot.target = null;
  }
  const pool = new ReusePool(size, () => ({
    serial: 0, at: 0, timer: null, run: null, weapon: null, missile: false,
    x: undefined, y: undefined, z: undefined, target: null, targetId: undefined,
  }), forget);

  function fire(slot) {
    // 포를 쏘면 같은 칸에 탄피 예약이 들어올 수 있다. 호출 전 값을 꺼내고 칸부터 반납한다.
    const { run, weapon, x, y, z, missile, target, targetId } = slot;
    forget(slot);
    pool.release(slot);
    run(weapon, x, y, z, missile, target && target.id === targetId ? target : null);
  }
  function onTimer(slot, ticket) {
    if (slot.serial !== ticket || slot.timer === null) return;
    slot.timer = null;
    fire(slot);
  }

  return {
    schedule(clock, ms, run, weapon, aim, missile = false, target = null) {
      const slot = pool.dequeue();
      slot.serial = ++serial;
      slot.weapon = weapon;
      slot.run = run;
      slot.x = aim?.x;
      slot.y = aim?.y;
      slot.z = aim?.z;
      slot.missile = missile;
      slot.target = target;
      slot.targetId = target?.id;
      if (clock === null) {
        try { slot.timer = timers.setTimeout(onTimer, ms, slot, slot.serial); }
        catch (error) { forget(slot); pool.release(slot); throw error; }
      } else slot.at = clock + ms / 1000;
    },
    drain(clock) {
      // 한 프레임에 만기가 겹쳐도 종전과 같은 등록 순서다. 발사 중 추가·취소한 예약도 반영한다.
      let i = pool.first;
      while (i !== -1) {
        const slot = pool.items[i];
        if (slot.timer === null && slot.at <= clock) {
          fire(slot);
          i = pool.first;
        } else i = pool.next[i];
      }
    },
    /** 이 발사가 아직 예약에 남아 있는지. */
    waits(run) {
      for (let i = pool.first; i !== -1; i = pool.next[i]) if (pool.items[i].run === run) return true;
      return false;
    },
    clear() {
      while (pool.first !== -1) {
        const slot = pool.items[pool.first];
        forget(slot);
        pool.release(slot);
      }
    },
    counts: () => pool.counts(),
    get length() { return pool.active; },
  };
}

// 발사관마다 표적을 하나만 고른다. 계속 커지는 적 번호로 배열을 늘리지 않는다.
export function createTargetCounts(size) {
  const pool = new ReusePool(size, () => ({ id: 0, count: 0 }));
  function find(id) {
    for (let i = pool.first; i !== -1; i = pool.next[i]) {
      if (pool.items[i].id === id) return pool.items[i];
    }
  }
  return {
    get(id) { return find(id)?.count; },
    set(id, count) {
      const slot = find(id) ?? pool.dequeue();
      slot.id = id;
      slot.count = count;
    },
    clear: () => pool.clear(),
    counts: () => pool.counts(),
  };
}
