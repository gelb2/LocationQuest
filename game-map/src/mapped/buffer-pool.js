// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 지도 조각이 쓰는 큰 배열의 풀. 페이지와 평면도 작업자가 하나씩 둔다.
// 빌린 버퍼는 GPU에 올린 직후나 조각을 닫을 때 돌아온다. 돌려받을 때 transfer로 옛 참조를 끊어, 쓰는 중인 배열을 다시 내주지 않는다.
import { touch as touchPage } from '../world-real/picture-size.js';

const least = 16384;

export class BufferPool {
  #surplusTimer;

  constructor({ limit, largest, surplus = 0, surplusIdle = 0 }) {
    Object.assign(this, { limit, largest, surplusLimit: surplus, surplusIdle });
    this.free = [];
    this.surplus = [];
    this.lent = new WeakSet();
    this.held = this.surplusHeld = this.stamp = 0;
    this.reused = this.reusedBytes = this.made = this.madeBytes = this.returned = this.dropped = 0;
  }

  #place(bytes) {
    let low = 0, high = this.free.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (this.free[middle].buffer.byteLength < bytes) low = middle + 1;
      else high = middle;
    }
    return low;
  }

  /** `bytes`가 들어가는 버퍼. 돌아온 것 가운데 가장 작은 것을 먼저 쓴다. 크기는 `bytes`보다 클 수 있다. */
  take(bytes) {
    if (bytes < least) return new ArrayBuffer(bytes);
    const at = this.#place(bytes), found = this.free[at]?.buffer;
    if (found && found.byteLength <= Math.max(bytes * 1.5, bytes + 65536)) {
      this.free.splice(at, 1);
      this.held -= found.byteLength;
      this.reused++;
      this.reusedBytes += found.byteLength;
      this.lent.add(found);
      return found;
    }
    // 두 배 사이를 네 칸으로 나눈 크기로 잡아, 비슷한 다음 조각도 같은 버퍼를 쓴다.
    const step = 2 ** (Math.floor(Math.log2(bytes)) - 2), size = Math.ceil(bytes / step) * step;
    const made = new ArrayBuffer(size);
    this.made++;
    this.madeBytes += size;
    this.lent.add(made);
    return made;
  }

  array(Type, length) { return new Type(this.take(length * Type.BYTES_PER_ELEMENT), 0, length); }

  /** 다른 스레드에서 넘겨받은 버퍼도 빌린 것과 같이 돌려받는다. */
  adopt(buffer) { if (buffer.byteLength >= least) this.lent.add(buffer); }

  /** 이 풀이 내주었거나 넘겨받은 배열만 돌려받는다. 다른 배열은 그대로 둔다. */
  recycle(array) { if (array?.buffer && this.lent.has(array.buffer)) this.give(array.buffer); }

  /** 이 버퍼를 읽는 곳이 더 없을 때 부른다. 부른 뒤 옛 배열의 길이는 0이다. */
  give(buffer) {
    if (!buffer?.byteLength || typeof buffer.transfer !== 'function') return;
    this.lent.delete(buffer);
    if (buffer.byteLength < least || buffer.byteLength > this.largest) {
      if (buffer.byteLength >= least) this.dropped++;
      buffer.transfer(0);
      return;
    }
    const own = buffer.transfer();
    this.returned++;
    this.free.splice(this.#place(own.byteLength), 0, { buffer: own, stamp: ++this.stamp });
    this.held += own.byteLength;
    while (this.held > this.limit) this.#evict();
  }

  /** 가장 오래 쓰지 않은 버퍼를 넘치는 자리로 옮긴다. 거기도 차면 바로 비운다. */
  #evict() {
    let oldest = 0;
    for (let i = 1; i < this.free.length; i++) if (this.free[i].stamp < this.free[oldest].stamp) oldest = i;
    const [{ buffer }] = this.free.splice(oldest, 1);
    this.held -= buffer.byteLength;
    if (this.surplusHeld + buffer.byteLength <= this.surplusLimit) {
      this.surplus.push(buffer);
      this.surplusHeld += buffer.byteLength;
      if (this.surplusIdle) {
        clearTimeout(this.#surplusTimer);
        this.#surplusTimer = setTimeout(() => this.trimSurplus(), this.surplusIdle);
      }
    } else {
      this.dropped++;
      buffer.transfer(0);
    }
  }

  /** 넘친 버퍼를 다른 스레드로 보내려고 꺼낸다. */
  spare() {
    clearTimeout(this.#surplusTimer);
    this.#surplusTimer = undefined;
    const buffers = this.surplus;
    this.surplus = [];
    this.surplusHeld = 0;
    return buffers;
  }

  trimSurplus() {
    for (const buffer of this.spare()) {
      this.dropped++;
      buffer.transfer(0);
    }
  }

  clear() {
    for (const { buffer } of this.free) buffer.transfer(0);
    for (const buffer of this.spare()) buffer.transfer(0);
    this.free.length = 0;
    this.held = 0;
  }

  counts() {
    const { held, surplusHeld, reused, reusedBytes, made, madeBytes, returned, dropped } = this;
    return { held, surplusHeld, free: this.free.length, reused, reusedBytes, made, madeBytes, returned, dropped };
  }
}

const MB = 2 ** 20, touchWorker = 'touch';
export const workerName = () => touchPage ? touchWorker : '';
/** 이 스레드의 지도 버퍼 풀. 휴대폰과 데스크톱이 같은 크기를 쓴다. 명소 모형 묶음은 558개 가운데 하나만 12MB를 넘는다(중간값 0.8MB, 가장 큰 것 18MB, 2026-12-28).
 * 32MB를 넘는 것은 돌아오는 즉시 비운다. */
export const mapBuffers = new BufferPool({ limit: 12 * MB, largest: 32 * MB, surplus: 8 * MB, surplusIdle: 1500 });
