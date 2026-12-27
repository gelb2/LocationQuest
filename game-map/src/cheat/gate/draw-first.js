// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 게임은 전투의 걸음을 셈한 뒤에 그린다. 그래서 웹뷰는 그리기 명령을 다 보낸 뒤 그 명령이 끝나기를 서서 기다린다.
// 켜면 앞 걸음의 모습을 먼저 그려 보내고 그 뒤에 걸음을 셈해, 기다리던 시간을 셈으로 채운다. 화면은 한 장 늦게 나오고 화면 글자가 그림보다 한 장 앞선다.
(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:draw-first');

export function openDrawFirst({ renderer, battle, count }) {
  return {
    has: () => true,
    start() {
      const { step, picture } = battle, own = {
        step(now) { flush(); waiting = [now]; },
        picture() { try { return picture.call(battle); } finally { if (waiting) { renderer.getContext().flush(); count(); flush(); } } },
      };
      let waiting;
      /** 그리지 않은 장의 걸음도 빠뜨리지 않는다. */
      function flush() { const late = waiting; waiting = undefined; if (late) step.call(battle, ...late); }
      Object.assign(battle, own);
      return () => { flush(); for (const [name, plain] of Object.entries({ step, picture })) if (battle[name] === own[name]) battle[name] = plain; };
    },
  };
}
