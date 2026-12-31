// 정본: [작전 화면](../../../../design/UI-CANON.md#화면-배치)
import { centerOf } from '../../mapped/mode-address.js';
import { readyOperation } from '../operation-ready.js';

/** 작전 화면. 첫 화면에서는 자료를 미리 받아 두고, 고른 작전을 돌려준다. */
export function operationPlan({ city, base, files, guard }) {
  const lifetime = new AbortController();
  let prepared, open = false;
  return {
    /** 작전 화면이 떠 있거나 여는 중이다. */
    get open() { return open; },
    /** 작전 선택에 쓸 지도 자료를 준비한다. */
    async ready(index, signal) {
      const active = AbortSignal.any([signal, lifetime.signal]);
      const made = await readyOperation(async life => {
        const { courseReady, prepareOperation } = await import('../operation.js');
        await courseReady();
        return prepareOperation({ index, base, city, signal: life });
      }, active);
      if (!active.aborted) prepared ??= made;
    },
    release() { lifetime.abort(); prepared = undefined; },
    /** 화면을 닫으면 undefined 다. `map` 은 뒤에 보이는 지도, `center()` 는 처음 가운데에 둘 위도와 경도, `cancelled()` 는 뒤로 가기로 떠나는 중인지, `launch()` 는 출격하기를 누른 그 자리에서 로딩 화면을 여는 일, `immediate()` 는 오프닝이 준비돼 출발지 준비를 기다리지 않고 곧장 떠날 수 있는지다. */
    async choose({ center, cancelled, map, cover, launch, immediate, signal }) {
      const index = await files.index();
      if (!index) throw new Error('서울 지도 조각 목록을 열지 못했습니다.');
      const { openOperation } = prepared ?? await import('../operation.js');
      if (cancelled()) return undefined;
      // 투입 화면이 닫히면 그 위에 연 무장고도 닫고, 하던 준비가 끝난 뒤에 다음 화면으로 간다.
      const life = new AbortController();
      let arming, behind;
      // 작전 화면이 지도를 덮는 동안에는 지도를 그리지 않고 고른 출발지를 짓는다.
      const hide = on => { (behind ??= map.stage())?.hideMap?.(on); };
      const arm = async at => {
        await map.standing();
        if (life.signal.aborted) return;
        await map.tiled();
        const mode = map.renderer()?.mode;
        if (!mode || life.signal.aborted) return;
        const waiting = mode.battleReady ? undefined : cover();
        hide(false);
        try { await guard.run(() => mode.openArmory(at, waiting, life.signal)); } finally { waiting?.close(); hide(!life.signal.aborted); }
      };
      const chosen = await openOperation({ index, city, base, prepared, cancelled, launch, immediate, signal, center: center(),
        async preview(at, progress, fresh) {
          await map.standing();
          if (!open || life.signal.aborted) return;
          hide(true);
          await map.stage()?.previewOperation(at, progress, fresh);
        },
        armory: at => arming = arm(at) }).finally(() => life.abort());
      // 무장고의 실패는 그 단추가 이미 콘솔에 남겼다.
      await arming?.catch(() => {});
      return chosen;
    },
    index: files.index,
    /** 출발지의 위도와 경도. */
    placeOf({ origin: { at: [x, z] } }, { grid }) {
      return centerOf([127, 38], [x + grid.west - 200000, z + 600000 - grid.north]);
    },
    begin() { open = true; },
    /** 작전을 골랐으면 투입이 끝난 뒤, 고르지 않았으면 화면이 닫힌 뒤다. 가려 둔 지도를 다시 그린다. */
    end(views) { for (const { renderer } of views) { renderer?.mode?.hideMap?.(false); renderer?.mode?.clearOperationPreview(); } open = false; },
  };
}
