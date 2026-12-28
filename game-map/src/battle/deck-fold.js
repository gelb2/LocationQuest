// 정본: [육교와 보행교](../../../design/BATTLE-CANON.md#육교와-보행교)
// 색인을 바꾸거나 메쉬를 덧붙이지 않고, 꺾이는 칸의 버텍스만 옮겨 보낸다.
function changed(at, start, end) {
  if (end === start) return;
  at.addUpdateRange(start * at.itemSize, (end - start) * at.itemSize);
  at.needsUpdate = true;
}

// 자세를 처음 값에서 바로 구한다. 8비트로 묶인 법선을 여러 번 반올림하면 빛 방향이 틀어진다.
function hinge(geometry, { move, remove, cuts }, b, half) {
  const { position, normal } = geometry.attributes, { spans } = geometry.userData;
  const [ux, uz] = b.dir, [ox, oz] = b.bridge.tile.offset;
  const x = half.center[0] - ox, z = half.center[1] - oz, size = normal.itemSize;
  const ranges = move.map(({ start, end }) => ({ start, end,
    points: position.array.slice(start * 3, end * 3), normals: normal.array.slice(start * size, end * size),
  }));
  // 다리가 떨어진 뒤에도 카메라가 그 칸의 새 높이를 본다.
  const cells = [], [w, n, e, s] = half.box, boxes = spans.boxes;
  for (let i = 0; i < boxes.length; i += 6) {
    if (boxes[i + 3] + ox >= w && boxes[i] + ox <= e && boxes[i + 5] + oz >= n && boxes[i + 2] + oz <= s) cells.push(i);
  }
  function erase(ranges) {
    for (const { start, end } of ranges) {
      position.array.fill(0, start * 3, end * 3);
      changed(position, start, end);
    }
  }
  let broken = false;
  return (y, tilt) => {
    if (!broken) {
      broken = true;
      for (const cut of cuts) if (!cut.open) {
        erase(cut.replace);
        spans.asleep.fill(0, cut.begin, cut.end);
        spans.count = Math.max(spans.count, cut.end);
        cut.open = true;
      }
      erase(remove);
    }
    const p = position.array, a = normal.array, cos = Math.cos(tilt), sin = Math.sin(tilt);
    let low = y;
    for (const { start, end, points, normals } of ranges) {
      for (let i = start, j = 0, k = 0; i < end; i++, j += 3, k += size) {
        const along = (points[j] - x) * ux + (points[j + 2] - z) * uz, up = points[j + 1] - b.deckY;
        const delta = along * (cos - 1) + up * sin;
        p[i * 3] = points[j] + delta * ux;
        p[i * 3 + 1] = y + up * cos - along * sin;
        p[i * 3 + 2] = points[j + 2] + delta * uz;
        low = Math.min(low, p[i * 3 + 1]);
        const side = normals[k] * ux + normals[k + 2] * uz, lift = normals[k + 1], turn = side * (cos - 1) + lift * sin;
        a[i * size] = Math.round(normals[k] + turn * ux);
        a[i * size + 1] = Math.round(lift * cos - side * sin);
        a[i * size + 2] = Math.round(normals[k + 2] + turn * uz);
      }
      changed(normal, start, end);
      changed(position, start, end);
    }
    for (const i of cells) boxes[i + 1] = Math.min(boxes[i + 1], low);
    spans.flocks = undefined;
    if (geometry.boundingBox.min.y > low) {
      geometry.boundingBox.min.y = low;
      geometry.boundingBox.getBoundingSphere(geometry.boundingSphere);
    }
  };
}

// 상판을 접을 때 GPU에서 도형 전체를 되읽지 않는다. 자주 고치는 두 배열만 조각을 닫을 때 돌려준다.
function keepUntilClose(geometry) {
  const { position, normal } = geometry.attributes;
  for (const attribute of [position, normal]) {
    const release = attribute.onUploadCallback;
    attribute.onUpload(() => {});
    geometry.addEventListener('dispose', () => release.call(attribute));
  }
}

/** 조각의 거리 그림이 올 때 한 번만 잇는다. 먼저 무너진 칸은 그 순간의 자세부터 그린다. */
export function joinWalks(tile, group) {
  if (!group.userData.footbridges) return;
  const mesh = group.children.find(child => child.name === 'Footbridges');
  if (!mesh) return;
  keepUntilClose(mesh.geometry);
  for (const { id, halves } of group.userData.footbridges) {
    const bridge = tile.decks.find(b => b.foot?.id === id);
    if (!bridge) continue;
    for (const b of bridge.spans) for (let i = 0; i < b.halves.length; i++) {
      const half = b.halves[i];
      half.fold = hinge(mesh.geometry, halves[(b.part - 1) * 2 + i], b, half);
      if (half.y !== undefined) half.fold(half.y, half.tilt);
    }
  }
}
