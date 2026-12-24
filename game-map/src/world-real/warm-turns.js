// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 첫 그림에 나올 물체를 보이지 않는 곳에 미리 그리는 차례. 여러 장에 나눠 그리는 동안에도 전투는 지나온 조각을 닫는다.

/** 조각이 서 있는지 본다. `world`의 바로 아래가 조각이다. */
export function standingTiles(world) {
  const closed = new WeakSet();
  function tileOf(object) {
    for (let at = object; at; at = at.parent) if (at.parent === world || closed.has(at)) return at;
  }
  return {
    /** 조각을 닫는다고 적고 그 조각을 돌려준다. */
    close(group) { closed.add(group); return group; },
    /** 물체마다 지금의 조각을 적어 두고, 그 조각이 닫혔는지 답한다. 닫을 때 지면은 조각에서 떨어지므로 나중에 부모로 찾을 수 없다. */
    watch(meshes) {
      const tiles = new Map(meshes.map(mesh => [mesh, tileOf(mesh)]));
      return mesh => closed.has(tiles.get(mesh));
    },
  };
}

/** `kinds`의 묶음마다 서 있는 물체 하나를 여덟 묶음씩 엮고 그린다. 엮는 사이 조각이 닫혔으면 같은 묶음의 다음 물체로 다시 한다. */
export async function warmTurns(kinds, { compile, ready, draw, gone, stopped, schedule, onBatch }) {
  // 컴파일을 하나씩 기다리면 병렬 컴파일을 지원하지 않는 장치에서 메쉬마다
  // 한 번씩 타이머를 기다린다. 제출 순서와 프레임당 작업 한도는 유지한다.
  for (let first = 0; first < kinds.length; first += 8) {
    let batch = kinds.slice(first, first + 8);
    while (batch.length) {
      if (stopped()) return;
      const turn = [], missed = [], wait = ready();
      for (const kind of batch) {
        const mesh = kind.find(each => !gone(each));
        if (mesh) turn.push([mesh, kind]);
      }
      await Promise.all(turn.map(([mesh]) => schedule(() => gone(mesh) ? undefined : compile(mesh))));
      if (turn.length) await wait();
      for (const [mesh, kind] of turn) await schedule(() => { if (gone(mesh)) missed.push(kind); else draw(mesh); });
      batch = missed;
    }
    onBatch?.();
  }
}
