// 정본: [자치구 소식 받기](../../../../SOURCE-PIPELINE-CANON.md#자치구-소식-받기)
import { decode } from './page.mjs';
import { permission } from './robots.mjs';

const agent = 'Mozilla/5.0 (compatible; seoul-events-reader/1.0)', gap = 1200, limit = 4_000_000, patience = 20_000, longest = 120;
const wait = ms => new Promise(done => setTimeout(done, ms));

/** 한 누리집을 읽는 사람. 한 번에 하나씩, 간격을 두고 받는다. 받아도 되는지는 그 누리집의 robots.txt에 묻는다. */
export function reader(origin) {
  let last = 0, rules, delay = 0, count = 0;
  async function get(address, tries = 2) {
    await wait(Math.max(0, last + Math.max(gap, delay * 1000) - Date.now()));
    try {
      count++;
      const answer = await fetch(address, { headers: { 'user-agent': agent, accept: 'text/html,*/*' }, signal: AbortSignal.timeout(patience), redirect: 'follow' });
      if (new URL(answer.url).host.replace(/^www\./u, '') !== new URL(address).host.replace(/^www\./u, '')) return { failed: '다른 누리집으로 보냄' };
      if (answer.status >= 500 && tries) throw new Error('HTTP ' + answer.status);
      if (!answer.ok) { await answer.body?.cancel(); return { failed: 'HTTP ' + answer.status }; }
      const bytes = new Uint8Array(await answer.arrayBuffer());
      return bytes.length > limit ? { failed: '너무 큼' } : { text: decode(bytes) };
    } catch (error) {
      last = Date.now();
      if (tries) { await wait(3000); return get(address, tries - 1); }
      return { failed: error.name === 'TimeoutError' ? '응답 없음' : error.cause?.code ?? error.message };
    } finally { last = Date.now(); }
  }
  return {
    get count() { return count; },
    async page(address) {
      if (rules === undefined) {
        const answer = await get(origin + '/robots.txt');
        // 규칙 파일이 없는 곳(4xx)은 막지 않은 곳이다. 답이 없는 곳은 그날 쉬어 간다.
        if (answer.failed && !/^HTTP 4/u.test(answer.failed)) return { failed: 'robots.txt를 읽지 못함: ' + answer.failed };
        rules = answer.text && !/<html|<!doctype/iu.test(answer.text) ? answer.text : '';
      }
      const asked = permission(rules, address);
      if (!asked.allowed) return { failed: 'robots.txt가 막음', closed: true };
      const slow = asked.delay > longest;
      if (slow && delay) return { failed: '누리집이 청한 간격이 길어 하루 한 장만 받음' };
      const first = !delay;
      if (!first || !slow) delay = asked.delay;
      const answer = await get(address);
      if (slow) delay = asked.delay;
      if (answer.text && /sabFingerPrint|location\.reload\(\)/u.test(answer.text) && answer.text.length < 3000) return { failed: '사람 확인을 요구함', closed: true };
      return answer;
    },
  };
}
