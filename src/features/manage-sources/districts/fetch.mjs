// 정본: [수집과 적재](../../../../SOURCE-PIPELINE-CANON.md#수집과-적재)
import { decode } from './page.mjs';
import { permission } from './robots.mjs';
import { failureOf, statusFailure } from './rules.mjs';

const agent = 'Mozilla/5.0 (compatible; seoul-events-reader/1.0)', gap = 1200, limit = 3_000_000, patience = 12_000, longest = 120, moves = 2;
const pause = ms => new Promise(done => setTimeout(done, ms));
const siteOf = address => new URL(address).host.replace(/^www\./u, '');
const refused = (failed, more) => ({ outcome: 'policy_error', failed, transient: false, ...more });

/** 정한 크기까지만 읽는다. */
async function bytesOf(answer) {
  if (Number(answer.headers.get('content-length')) > limit) { await answer.body?.cancel(); return null; }
  const parts = []; let size = 0;
  for await (const part of answer.body ?? []) { size += part.length; if (size > limit) return null; parts.push(part); }
  return new Uint8Array(Buffer.concat(parts));
}

/** 한 누리집을 읽는 사람. 한 번에 하나씩, 간격을 두고 받는다. 받아도 되는지는 그 누리집의 robots.txt에 묻는다. 실패하면 까닭과 다시 해도 되는지를 주고, 다시 하는 때는 부른 쪽이 정한다. */
export function reader(origin, { get = fetch, wait = pause } = {}) {
  let last = 0, rules, delay = 0, count = 0, read = 0;
  async function once(address) {
    let at = address;
    try {
      for (let moved = 0; ; moved++) {
        await wait(Math.max(0, last + Math.max(gap, delay * 1000) - Date.now()));
        count++;
        const answer = await get(at, { headers: { 'user-agent': agent, accept: 'text/html,application/json,*/*' }, signal: AbortSignal.timeout(patience), redirect: 'manual' });
        last = Date.now();
        const next = answer.status >= 300 && answer.status < 400 && answer.headers.get('location');
        if (next) {
          await answer.body?.cancel();
          at = new URL(next, at).href;
          if (siteOf(at) !== siteOf(address)) return refused('다른 누리집으로 보냄', { moved: true });
          if (moved >= moves) return refused('자리를 세 번 넘게 옮김');
          continue;
        }
        if (!answer.ok) { await answer.body?.cancel(); return statusFailure(answer.status); }
        const type = answer.headers.get('content-type') ?? '';
        if (type && !/text|json|xml/iu.test(type)) { await answer.body?.cancel(); return refused('글이 아닌 파일: ' + type.slice(0, 40)); }
        const bytes = await bytesOf(answer);
        return bytes ? { text: decode(bytes), status: answer.status, type: type || 'text/html' } : refused('3MB보다 큼');
      }
    } catch (error) { return failureOf(error); } finally { last = Date.now(); }
  }
  return {
    get count() { return count; },
    /** 간격이 길어 하루에 한 장만 받는 누리집. */
    get single() { return delay > longest; },
    async page(address) {
      if (rules === undefined) {
        const answer = await once(origin + '/robots.txt');
        // 규칙 파일이 없는 곳(4xx)은 막지 않은 곳이다. 답이 없는 곳은 그날 쉬어 간다.
        if (answer.failed && !(answer.status >= 400 && answer.status < 500) && !answer.moved) return { ...answer, failed: 'robots.txt를 읽지 못함: ' + answer.failed };
        rules = answer.text && !/<html|<!doctype/iu.test(answer.text) ? answer.text : '';
      }
      const asked = permission(rules, address);
      if (!asked.allowed) return refused('robots.txt가 막음');
      if (asked.delay > longest && read) return refused('누리집이 청한 간격이 길어 하루 한 장만 받음');
      // 규칙 파일 바로 다음의 첫 장은 청한 간격을 기다리지 않는다.
      if (read) delay = asked.delay;
      read++;
      const answer = await once(address);
      delay = asked.delay;
      if (answer.text && /sabFingerPrint|location\.reload\(\)/u.test(answer.text) && answer.text.length < 3000) return refused('사람 확인을 요구함');
      return answer;
    },
  };
}
