// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// WebKit은 메모리 한도를 넘긴 탭을 새 프로세스에서 다시 열 수 있다.
// 그때 이전 문서의 evaluate 응답이 오지 않아도 검사와 기록을 마친다.
export async function watchLap(ctx, run) {
  const { page, position, record } = ctx;
  const stopped = Promise.withResolvers();
  let last, timer, ended = false;

  function interrupt(reason) {
    if (ended) return;
    ended = true;
    stopped.reject(new Error(reason));
  }
  function crashed() { interrupt('회차 주행 중 브라우저가 중단됨'); }
  async function navigated(frame) {
    if (!last || frame !== page.mainFrame()) return;
    // 같은 문서의 주소 변경은 허용한다. 새 문서에는 이전 정차 관측기가 없다.
    const same = await frame.evaluate(() => typeof window.closeLapStops === 'function').catch(() => false);
    if (!same) interrupt('회차 주행 중 문서가 교체됨');
  }
  function sample(row) {
    if (ended) return;
    if (!last || row.tick > last.tick && row.frame > last.frame) {
      clearTimeout(timer);
      timer = setTimeout(() => interrupt('회차 주행 중 30초 동안 새 전투 틱과 화면을 확인하지 못함'), 30000);
      last = row;
    }
    position?.(row);
  }
  page.on('crash', crashed);
  page.on('framenavigated', navigated);
  try {
    return await Promise.race([run({ ...ctx, position: sample }), stopped.promise]);
  } catch (error) {
    if (ended) {
      if (last) record('중단 전 마지막 주행', last);
      await page.close().catch(() => {});
    }
    throw error;
  } finally {
    ended = true;
    clearTimeout(timer);
    page.off('crash', crashed);
    page.off('framenavigated', navigated);
  }
}
