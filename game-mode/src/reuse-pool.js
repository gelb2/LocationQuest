// 정본: [지도 전투](../../design/BATTLE-CANON.md)
// 생성·등록은 로딩 때 한 번. 중간 반납은 빈 칸에 연결하며 나머지 발사 순서는 유지한다.
export class ReusePool {
  constructor(size, prepare, retire) {
    if (!Number.isSafeInteger(size) || size < 1) throw new RangeError('고정 풀 크기');
    this.items = new Array(size);
    this.index = new Map();
    this.next = new Int32Array(size);
    this.prev = new Int32Array(size).fill(-2);
    this.first = this.last = -1;
    this.free = 0;
    this.active = this.peak = this.acquires = this.releases = this.overflow = 0;
    this.retire = retire;
    for (let i = 0; i < size; i++) {
      const item = prepare(i);
      if (this.index.has(item)) throw new Error('고정 풀 원소 중복');
      this.index.set(item, i);
      this.items[i] = item;
      this.next[i] = i + 1 < size ? i + 1 : -1;
    }
  }

  dequeue() {
    if (this.free === -1) {
      const first = this.first;
      this.overflow++;
      this.retire?.(this.items[first]);
      if (this.prev[first] !== -2) this.release(this.items[first]);
    }
    const i = this.free;
    this.free = this.next[i];
    this.prev[i] = this.last;
    this.next[i] = -1;
    if (this.last === -1) this.first = i;
    else this.next[this.last] = i;
    this.last = i;
    this.acquires++;
    this.peak = Math.max(this.peak, ++this.active);
    return this.items[i];
  }

  release(item) {
    const i = this.index.get(item);
    if (i === undefined || this.prev[i] === -2) return false;
    const before = this.prev[i], after = this.next[i];
    if (before < 0) this.first = after;
    else this.next[before] = after;
    if (after < 0) this.last = before;
    else this.prev[after] = before;
    this.prev[i] = -2;
    this.next[i] = this.free;
    this.free = i;
    this.active--;
    this.releases++;
    return true;
  }

  clear() {
    while (this.first !== -1) this.release(this.items[this.first]);
  }

  counts() {
    return { size: this.items.length, active: this.active, peak: this.peak,
      acquire: this.acquires, release: this.releases, overflow: this.overflow };
  }
}
