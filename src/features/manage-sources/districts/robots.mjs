// 정본: [자치구 소식 받기](../../../../SOURCE-PIPELINE-CANON.md#자치구-소식-받기)

/** 받은 글을 AI가 번역하므로, AI 읽기를 막은 곳도 막힌 곳으로 본다. */
const readers = ['*', 'claudebot', 'claude-user'];

/** robots.txt를 이름별 규칙으로 읽는다. 이름이 이어진 줄은 같은 규칙을 함께 쓴다. */
export function rulesOf(text) {
  const groups = new Map(); let names = [], open = false;
  for (const raw of text.replace(/^\uFEFF/u, '').replace(/<\/?pre>/giu, '').split(/\r?\n/u)) {
    const [, key, value] = /^\s*([a-z-]+)\s*:\s*([^#]*)/iu.exec(raw) ?? [];
    if (!key) continue;
    const field = key.toLowerCase(), said = value.trim();
    if (field === 'user-agent') {
      if (!open) names = [];
      open = true; names.push(said.toLowerCase());
      if (!groups.has(said.toLowerCase())) groups.set(said.toLowerCase(), { rules: [], delay: 0 });
    } else if (field === 'allow' || field === 'disallow') {
      open = false;
      // 이름 없이 적은 규칙은 모두에게 하는 말로 읽는다.
      if (!names.length) { names = ['*']; groups.set('*', { rules: [], delay: 0 }); }
      if (said) for (const name of names) groups.get(name).rules.push({ allow: field === 'allow', path: said });
    } else if (field === 'crawl-delay') {
      open = false;
      for (const name of names) groups.get(name).delay = Number(said) || 0;
    }
  }
  return groups;
}

const shape = path => new RegExp('^' + path.replace(/[.+?^{}()|[\]\\]/gu, '\\$&').replaceAll('*', '.*').replace(/\\?\$(?=.)/gu, '\\$'), 'u');

function groupAllows(group, path) {
  let best = { length: -1, allow: true };
  for (const rule of group.rules) {
    if (!shape(rule.path).test(path)) continue;
    const { length } = rule.path;
    if (length > best.length || (length === best.length && rule.allow)) best = { length, allow: rule.allow };
  }
  return best.allow;
}

/** 이 주소를 받아도 되는지와, 누리집이 청한 간격(초). */
export function permission(text, address) {
  const { pathname, search } = new URL(address), groups = rulesOf(text);
  const mine = readers.map(name => groups.get(name)).filter(Boolean);
  return { allowed: mine.every(group => groupAllows(group, pathname + search)), delay: Math.max(0, ...mine.map(group => group.delay)) };
}
