// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
/** 조각의 건물 설정을 100채씩 `send`로 보내며 쉰다. 한 번에 보내면 복사하느라 보내는 스레드가 5ms 멈춘다. */
export function* settingsParts(entries, send) {
  let part = {}, count = 0;
  for (const key in entries) {
    part[key] = entries[key];
    if (++count % 100) continue;
    send(part);
    part = {};
    yield;
  }
  send(part);
}

/** 평면도 요청보다 먼저 나뉘어 온 설정을 작업자가 모아 둔다. 요청 없이 떠난 조각의 것은 뒤에 온 여덟 벌에 밀려 버려진다. */
export function earlySettings() {
  const held = new Map();
  return {
    keep(id, part) {
      if (!held.has(id)) held.set(id, {});
      Object.assign(held.get(id), part);
      if (held.size > 8) held.delete(held.keys().next().value);
    },
    /** 요청에 실려 온 설정이나, 그 번호로 먼저 받은 설정. */
    take(settings) {
      if (typeof settings !== 'number') return settings;
      const found = held.get(settings);
      if (!found) throw new Error('건물 설정이 평면도 작업자에 없습니다.');
      held.delete(settings);
      return found;
    },
  };
}
