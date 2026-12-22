// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
import assert from 'node:assert/strict';

// page.evaluate에서 호출한다. 일반 주행은 메모리를 읽고 저장 경계에서만 디스크와 대조한다.
export function readProgress(saved = false, browser = window) {
  const source = saved ? browser.localStorage : browser.__battle.records;
  return {
    story: JSON.parse(source.getItem('lq:argos')),
    run: JSON.parse(source.getItem('lq-battle-argos')),
    operation: JSON.parse(source.getItem('lq:argos-operation')),
  };
}

export function checkStory(before, after) {
  for (const key of ['chapters', 'heard', 'visited', 'scanned']) {
    assert.ok(Array.isArray(before?.[key]) && Array.isArray(after?.[key]) &&
      before[key].every(id => after[key].includes(id)), '아르고스 기록 소실 ' + key);
  }
}

export function checkLap(row, { story, run }) {
  assert.equal(story?.loops, row.loops, '저장한 이야기 회차');
  assert.equal(run?.count, row.count, '저장한 주행 회차');
  assert.equal(story.pendingReturn, 0, '다음 회차 반영 누락');
  assert.equal(story.early, row.early, '신림동 진입 판정 변경');
  assert.deepEqual(story.chapters, row.chapters, '저장한 장 누락');
  assert.deepEqual(story.scanned, row.scans, '저장한 스캔 누락');
  assert.deepEqual(run.visits, row.visits, '저장한 방문 기록 누락');
}

export async function pauseAndCheck(page) {
  const before = await page.evaluate(readProgress);
  await page.keyboard.press('Escape');
  await page.locator('#battle-command[data-paused]').waitFor({ state: 'visible' });
  const stored = await page.evaluate(readProgress, true);
  const paused = await page.evaluate(readProgress);
  assert.deepEqual(stored, paused, '일시정지 때 저장 누락');
  // 첫 표본과 키 입력 사이에 새 방송이나 방문이 추가될 수 있다.
  checkStory(before.story, stored.story);
  assert.ok(before.run && stored.run && before.operation && stored.operation, '주행 기록 또는 작전 누락');
  assert.deepEqual(stored.operation, before.operation, '저장한 작전 변경');
  assert.equal(stored.run.count, before.run.count, '저장한 회차 변경');
  for (const [id, count] of Object.entries(before.run.visits)) {
    assert.ok(stored.run.visits[id] >= count, '일시정지 후 방문 소실 ' + id);
  }
  return stored;
}
