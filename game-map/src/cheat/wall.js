// 정본: [치트 검증판](../../../design/BATTLE-CANON.md#치트-검증판)
// 치트 빌드의 첫 스크립트. 저장소 이름 앞에 표식을 붙여 일반 게임의 저장과 나눈다. 묶지 않고 그대로 내보낸다.
(() => {
  const own = name => 'lq-cheat:' + name;
  const wrap = (kind, names) => {
    for (const name of names) {
      const plain = kind[name];
      kind[name] = function (key, ...rest) { return plain.call(this, own(key), ...rest); };
    }
  };
  if (globalThis.Storage) wrap(Storage.prototype, ['getItem', 'setItem', 'removeItem']);
  if (globalThis.IDBFactory) wrap(IDBFactory.prototype, ['open', 'deleteDatabase']);
})();
