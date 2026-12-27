// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
// 파괴 계산이 한 동작 안에서만 쓰는 정점 자리. 로딩 때 한 번 잡고, 표시한 곳까지 되감아 다시 쓴다.
import { ReusePool } from '../../../game-mode/src/reuse-pool.js';

/** 절단 입력·출력의 속성과 성분 수. `position` 이 처음이다. */
export const fields = { position: 3, normal: 3, uv: 2, rim: 3, color: 3, finish: 3, skin: 4, tint: 4, trim: 4, coverOwner: 1 };
export const fieldNames = Object.keys(fields);

/**
 * 꼭짓점 `vertices` 개의 자리와 기록 `records` 장. 기록은 `first` 부터 `count` 개를 가리키고 속성 배열은 함께 쓴다.
 * `open` 한 기록은 `seal` 로 길이를 정해야 다음 기록을 연다. 자리가 모자라면 `short` 에 세고 던진다.
 */
export function soupWork(vertices, records = 512) {
  const buffers = {};
  for (const name of fieldNames) buffers[name] = new Float32Array(vertices * fields[name]);
  const borrowed = new Array(records);
  const pool = new ReusePool(records, () => {
    const record = { first: 0, count: 0 };
    for (const name of fieldNames) record[name] = undefined;
    return record;
  });
  let depth = 0, used = 0, peak = 0, short = 0, holder = null;
  function fail(count) {
    short++;
    throw new RangeError(`절단 작업 자리 부족 ${used}+${count}/${vertices}, 기록 ${depth}/${records}`);
  }
  return {
    buffers,
    get free() { return vertices - used; },
    open() {
      if (depth === records) fail(0);
      const record = pool.dequeue();
      record.first = used;
      record.count = 0;
      for (const name of fieldNames) record[name] = undefined;
      borrowed[depth++] = record;
      return record;
    },
    /** 마지막으로 연 기록에 꼭짓점을 `count` 개까지 쓸 수 있는지 본다. */
    need(count) { if (used + count > vertices) fail(count); },
    seal(record, count) {
      this.need(count);
      record.count = count;
      used = record.first + count;
      if (used > peak) peak = used;
    },
    mark: () => depth,
    /** 기록을 쥔 채 프레임을 넘기는 일이 적어 둔다. 다른 계산이 자리를 찾으면 `finish` 로 그 일을 먼저 마친다. */
    hold(finish) { holder = finish; },
    settle() { const finish = holder; holder = null; finish?.(); },
    rewind(mark) {
      while (depth > mark) {
        const record = borrowed[--depth];
        used = record.first;
        pool.release(record);
      }
    },
    counts: () => ({ vertices, used, peak, records, borrowed: depth, short }),
  };
}

let shared;
/** 지도 전투가 함께 쓰는 자리. 여러 프레임에 나눠 자르던 건물이 자리를 쥐고 있으면 마저 자른 뒤에 준다. */
export function battleWork() { shared ??= soupWork(vertexRoom); shared.settle(); return shared; }
export const vertexRoom = 147456;   // 서울 조각의 큰 건물 716채를 잰 최고는 119,856개다
