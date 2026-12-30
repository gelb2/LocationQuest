// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 휴대폰의 시험용 탭에서 첫 화면의 단추를 눌러 전투에 들어간다. 누르고 확인하는 글은 아이폰, 맥과 함께 쓴다(verification/cheat/home-entry.js).
import { entryScript, homeAddress, oldAddress } from '../../verification/cheat/home-entry.mjs';

const pause = ms => new Promise(done => setTimeout(done, ms)), empty = '/game-map/battle-prefetch.json';

/** `before` 는 게임보다 먼저 돌 글이다. `old` 면 첫 화면의 문이 없던 옛 판으로 보고 전투 주소로 연다. 확인한 조건을 돌려주고, 확인하지 못하면 까닭을 던진다.
 * 앞 회차의 전투는 이 탭의 저장소에 남아 투입이 그 전투를 잇는다. 빈 답으로 나간 뒤 이 주소의 저장만 지우고 연다. */
export async function enterBattle(tab, origin, { before = '', old = false, seconds = 480, wait = pause } = {}) {
  await tab.before();
  await tab.send('Page.navigate', { url: origin + empty });
  for (let i = 0; !await tab.read(`location.href === ${JSON.stringify(origin + empty)} && document.readyState === 'complete'`).catch(() => false); i++) { if (i === 40) throw new Error('시험용 탭을 비우지 못했습니다'); await wait(500); }
  await tab.read('sessionStorage.clear()');
  await tab.clear(origin);
  const given = old ? { entry: 'address' } : {};
  await tab.before(`${before};\n${entryScript()}addEventListener('DOMContentLoaded', () => { window.lqEntry.run(${JSON.stringify(given)}).then(facts => { if (facts) window.lqEntered = { facts }; }, error => { window.lqEntered = { problem: String(error?.message ?? error) }; }); });`);
  await tab.send('Page.navigate', { url: `${origin}/${old ? oldAddress() : homeAddress()}` });
  for (let past = 0; past < seconds; past++) {
    await wait(1000);
    const told = await tab.read('window.lqEntered').catch(() => undefined);
    if (told?.problem) throw new Error('재지 못함: ' + told.problem);
    if (told) return told.facts;
  }
  throw new Error(`재지 못함: ${seconds}초 안에 전투에 들어가지 못했습니다`);
}
