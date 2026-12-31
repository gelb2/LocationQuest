import { StaticDrawUsage } from 'three';

/** 묶음을 만들 때 속성마다 다시 쓸 전송 구간을 하나 잡는다. */
export function trackRows(attribute, compare = false) {
  const range = attribute.rowRange = { start: 0, count: 0 };
  attribute.dirtyFirst = Infinity;
  attribute.dirtyEnd = 0;
  if (compare) {
    const { buffer, byteOffset, length } = attribute.array;
    attribute.rowBits = new Uint32Array(buffer, byteOffset, length);
    attribute.uploadedRows = new Uint32Array(length);
  }
  // Three.js는 첫 버퍼를 통째로 만든 뒤 갱신 구간을 직접 비우지 않는다.
  attribute.onUpload(function () {
    const { rowBits, uploadedRows } = this;
    if (uploadedRows) {
      if (!this.rowsUploaded || !range.count || range.count === rowBits.length) uploadedRows.set(rowBits);
      else for (let i = range.start, end = i + range.count; i < end; i++) uploadedRows[i] = rowBits[i];
      this.rowsUploaded = true;
    }
    range.count = 0;
    this.clearUpdateRanges();
  });
}

/** 그리지 않은 동안 밀린 메쉬의 속성을 통째로 예약한다. */
export function renew({ geometry, instanceMatrix, instanceColor }) {
  for (const attribute of [...Object.values(geometry?.attributes ?? {}), geometry?.index, instanceMatrix, instanceColor]) {
    const own = attribute?.isInterleavedBufferAttribute ? attribute.data : attribute;
    if (!own?.clearUpdateRanges || !own.array) continue;
    const { rowRange: range } = own;
    // instanceColor는 사용 힌트가 StaticDrawUsage여도 행이 바뀐다.
    if (!range && own.usage === StaticDrawUsage) continue;
    own.clearUpdateRanges();
    if (range) {
      // 업로드 전에 부분 갱신이 들어오면 sendRows가 이 전체 범위를 합친다.
      range.start = 0;
      range.count = own.array.length;
      own.updateRanges.push(range);
    }
    own.needsUpdate = true;
  }
}

export function markRange(attribute, first, end) {
  attribute.dirtyFirst = Math.min(attribute.dirtyFirst, first);
  attribute.dirtyEnd = Math.max(attribute.dirtyEnd, end);
}

/** Float32에 적힐 값으로 견준다. -0의 부호도 그대로 보낸다. */
export function writeRow(attribute, row, from, offset = 0) {
  const { array, itemSize } = attribute, start = row * itemSize;
  let changed = false;
  for (let k = 0; k < itemSize; k++) {
    const value = Math.fround(from[offset + k]);
    if (Object.is(array[start + k], value)) continue;
    array[start + k] = value;
    changed = true;
  }
  if (changed) markRange(attribute, start, start + itemSize);
}

export function swapRows(attribute, a, b) {
  const { array, itemSize } = attribute, first = a * itemSize, second = b * itemSize;
  let changed = false;
  for (let k = 0; k < itemSize; k++) {
    const value = array[first + k], other = array[second + k];
    if (Object.is(value, other)) continue;
    array[first + k] = other;
    array[second + k] = value;
    changed = true;
  }
  if (changed) markRange(attribute, Math.min(first, second), Math.max(first, second) + itemSize);
}

/** 화면 밖에서 올리지 못했던 구간도 합친다. 다른 카메라가 읽을 뒷줄도 포함한다. */
export function sendRows(attribute) {
  let { dirtyFirst: first, dirtyEnd: end } = attribute;
  if (!end) return;
  attribute.dirtyFirst = Infinity;
  attribute.dirtyEnd = 0;
  const { rowRange: range, updateRanges, rowsUploaded, rowBits, uploadedRows, itemSize } = attribute;
  if (updateRanges.length) {
    first = Math.min(first, range.start);
    end = Math.max(end, range.start + range.count);
  } else if (rowsUploaded) {
    // 고르는 동안 바뀌었다 돌아온 값은 전송하지 않는다. 차이가 남은 양 끝은 행 단위로 보낸다.
    while (first < end && rowBits[first] === uploadedRows[first]) first++;
    if (first === end) return;
    while (rowBits[end - 1] === uploadedRows[end - 1]) end--;
    first = Math.floor(first / itemSize) * itemSize;
    end = Math.ceil(end / itemSize) * itemSize;
  }
  range.start = first;
  range.count = end - first;
  updateRanges.length = 0;
  updateRanges.push(range);
  attribute.needsUpdate = true;
}
