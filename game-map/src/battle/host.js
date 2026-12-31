// 정본: [전투를 켜는 주소와 파일](../../../design/BATTLE-CANON.md)
export let canvas = null;
let owner;

export function bindCanvas(next) {
  const binding = {};
  owner = binding;
  canvas = next;
  return () => {
    if (owner !== binding) return;
    owner = undefined;
    canvas = null;
  };
}
