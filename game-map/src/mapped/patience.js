/**
 * `ms`가 지나면 끝난다. 주 스레드가 막혀 있던 동안은 한 번으로만 센다. 로딩이 스레드를 오래 잡으면
 * setTimeout 하나는 이미 와 있는 응답보다 먼저 불려 받은 값을 버리게 한다.
 */
export function patience(ms, { step = 100, timer = setTimeout, clear = clearTimeout } = {}) {
  let left = Math.ceil(ms / step), id;
  const done = new Promise(resolve => {
    const tick = () => { if (left-- > 0) id = timer(tick, step); else resolve(); };
    tick();
  });
  return { done, stop: () => clear(id) };
}
