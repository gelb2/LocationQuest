// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
/** 한 번 만들어 여럿이 기다리는 준비의 소식. 일이 하나 끝날 때마다 지금 기다리는 모두에게 알린다. 먼저 시작한 준비를 나중에 기다리는 쪽도 그때부터 듣는다. */
export function preparationNews() {
  const ears = new Set();
  function tell() { for (const ear of ears) ear(); }
  return {
    tell,
    /** 차례표 `queue`에 맡긴 일이 끝나면 알린다. 시간만 지난 것은 알리지 않아서, 멈춘 준비는 그대로 끊긴다. */
    telling: queue => async work => {
      const result = await queue(work);
      tell();
      return result;
    },
    async hear(work, ear) {
      if (!ear) return work;
      ears.add(ear);
      try { return await work; } finally { ears.delete(ear); }
    },
  };
}
