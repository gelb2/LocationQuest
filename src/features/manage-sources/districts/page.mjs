// 정본: [자치구 소식 받기](../../../../SOURCE-PIPELINE-CANON.md#자치구-소식-받기)
// 게시판 틀이 달라도 목록은 "상세 주소가 든 링크와 그 둘레의 글"이다. 구마다 다른 것은 상세 주소의 모양뿐이라 그 모양만 설정에 둔다.

const names = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', middot: '·', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', hellip: '…', ndash: '–', mdash: '—', times: '×' };
export const unescape = text => text.replace(/&(?:#x([\da-f]+)|#(\d+)|([a-z]+));/giu, (all, hex, number, name) =>
  hex || number ? String.fromCodePoint(Math.min(0x10FFFF, hex ? parseInt(hex, 16) : Number(number))) : names[name.toLowerCase()] ?? all);

/** 받은 바이트를 글로 바꾼다. 머리글이 거짓일 수 있어 UTF-8로 읽히지 않으면 CP949로 읽는다. */
export function decode(bytes) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { /* 옛 누리집 */ }
  const loose = new TextDecoder('utf-8').decode(bytes), old = new TextDecoder('euc-kr').decode(bytes);
  const broken = text => text.split('\uFFFD').length;
  return broken(loose) <= broken(old) ? loose : old;
}

const inside = name => new RegExp(`<(${name})\\b[^>]*>([\\s\\S]*?)</\\1\\s*>|<([a-z]+)\\b[^>]*class\\s*=\\s*["'](?:[^"']*\\s)?${name}(?:\\s[^"']*)?["'][^>]*>([\\s\\S]*?)</\\3\\s*>`, 'giu');

/** 화면에 보이지 않는 부분을 지운다. */
export const visible = html => html.replace(/<!--[\s\S]*?-->|<(script|style|noscript|template)\b[\s\S]*?<\/\1\s*>/giu, ' ');

// 속성 값에 든 `<`와 `>`를 태그의 끝으로 읽지 않는다. 따옴표가 어긋난 태그는 다음 꺾쇠까지 지운다.
const tags = /<\/?[a-z][^<>"']*(?:(?:"[^"]*"|'[^']*')[^<>"']*)*>|<[a-z!/][^<>]*>/giu;

/** 화면에 보이는 글. 줄을 나누는 태그는 줄바꿈으로 남긴다. */
export const plain = html => unescape(visible(html).replace(/<(?:br|\/?(?:p|div|li|tr|dt|dd|h[1-6]|table|ul|dl|td|th))\b[^>]*>/giu, '\n').replace(tags, ' '))
  .replace(/[^\S\n]+/gu, ' ').replace(/ ?\n[\s]*/gu, '\n').trim();
const oneLine = html => plain(html).replaceAll('\n', ' ');

/**
 * 목록에서 상세 주소와 그 둘레의 글을 뽑는다.
 * 링크가 덩어리의 끝에 있는 목록은 `block`에 덩어리의 class를 적는다.
 * `title`은 제목이 든 태그나 class, `skip`은 지울 소개 글, `has`는 행사 칸에만 있는 글이다. 같은 행사로 가는 배너를 목록으로 읽지 않는다.
 * `link`는 상세 주소(또는 누르는 함수)의 모양이고 첫 괄호가 원본 번호다. `address`는 번호로 상세 주소를 만드는 틀이며, 없으면 링크 주소를 그대로 쓴다.
 */
export function listed(html, { address, link, list, block, title, skip, has }) {
  const page = visible(html), shape = new RegExp(link, 'u'), found = new Map();
  const spots = [];
  for (const tag of page.matchAll(/<(?:a|button|li|div|tr|td)\b[^<>"']*(?:(?:"[^"]*"|'[^']*')[^<>"']*)*>/giu)) {
    const hit = shape.exec(unescape(tag[0]));
    if (hit) spots.push({ at: tag.index, id: hit.slice(1).filter(Boolean).join('/'), hit: hit[0], tag: tag[0] });
  }
  for (const [index, spot] of spots.entries()) {
    if (found.has(spot.id)) continue;
    const next = spots.slice(index + 1).find(other => other.id !== spot.id);
    const row = block ? within(page, spot.at, block) : around(page, spot.at), whole = row ?? page.slice(spot.at, Math.min(next?.at ?? Infinity, spot.at + 4000)), text = skip ? whole.replace(inside(skip), ' ') : whole;
    if (has && !text.includes(has)) continue;
    const own = spots.filter(other => other.id === spot.id)
      .map(other => label(page, other)).filter(said => said && !buttons.test(said)).sort((a, b) => b.length - a.length);
    const href = unescape(/href\s*=\s*["']([^"']*)/iu.exec(spot.tag)?.[1] ?? '');
    const path = address ? address.replaceAll('{id}', spot.id) : href;
    found.set(spot.id, { id: spot.id, address: new URL(path, list).href, title: (title ? unescape(oneLine([...text.matchAll(inside(title))].map(hit => hit[2] ?? hit[4])[0] ?? '')) : headline(text) || own[0]) ?? '', text: oneLine(text).slice(0, 1200) });
  }
  return [...found.values()];
}

/** 목록을 화면의 자료(JSON)로 싣는 누리집. `json`은 배열 이름과 칸 이름이다. */
export function listedJson(html, { list, json, address: shape }) {
  const at = html.indexOf(`"${json.list}":[`);
  if (at < 0) return [];
  let depth = 0, quoted = false, end = at + json.list.length + 3;
  for (const start = end; end < html.length; end++) {
    const sign = html[end];
    if (quoted) { if (sign === '\\') end++; else if (sign === '"') quoted = false; continue; }
    if (sign === '"') quoted = true; else if (sign === '[') depth++; else if (sign === ']' && --depth === 0) break;
    if (end === start && sign !== '[') return [];
  }
  return JSON.parse(html.slice(at + json.list.length + 3, end + 1)).map(row => {
    const cell = (name, between) => [name].flat().filter(Boolean).map(each => String(row[each] ?? '')).filter(Boolean).join(between), id = cell(json.id);
    const address = new URL(shape ? shape.replaceAll('{id}', id) : row[json.address], list).href;
    return { id: id || (/(\d+)\D*$/u.exec(address)?.[1] ?? address), address, title: oneLine(String(row[json.title] ?? '')),
      text: `기간: ${cell(json.period, ' ~ ')} 장소: ${cell(json.place, ' ')} 장르: ${cell(json.genre)}`, ...(json.fee && { fee: cell(json.fee) }) };
  });
}

/** 목록에서 잘린 제목(`…`)을 상세 화면에서 채운다. */
export function wholeTitle(html, title) {
  const cut = /^(.{6,}?)\s*(?:…|\.{3})$/u.exec(title)?.[1];
  if (!cut) return title;
  const found = plain(html).split('\n').filter(line => line.startsWith(cut) && line.length < 160 && !/(?:…|\.{3})$/u.test(line));
  return found.sort((a, b) => a.length - b.length)[0] ?? title;
}

const buttons = /^(?:상세|자세히|신청|예매|예약|해당\s*페이지|바로|더보기|새 창|이미지)/u;

/** 덩어리 안의 제목. 제목 태그나 제목을 뜻하는 class를 쓴 자리를 읽는다. */
function headline(block) {
  for (const shape of [/<(h[1-6])\b[^>]*>([\s\S]*?)<\/\1/iu, /<([a-z]+)\b[^>]*class\s*=\s*["'][^"']*(?:tit|subject|title|sbj)[^"']*["'][^>]*>([\s\S]*?)<\/\1/iu]) {
    const said = oneLine(shape.exec(block)?.[2] ?? '');
    if (said.length > 3 && said.length < 200 && !buttons.test(said)) return said;
  }
  return '';
}

function within(page, at, name) {
  const starts = [...page.matchAll(new RegExp(`<[a-z]+\\b[^>]*class\\s*=\\s*["'](?:[^"']*\\s)?${name}(?:\\s[^"']*)?["']`, 'giu'))].map(({ index }) => index);
  const from = starts.filter(start => start <= at).at(-1);
  return from === undefined ? null : page.slice(from, starts.find(start => start > at) ?? from + 6000);
}

const label = (page, spot) => {
  const name = /^<([a-z]+)/iu.exec(spot.tag)[1], end = page.indexOf('</' + name, spot.at);
  const said = oneLine(page.slice(spot.at, end < 0 ? spot.at + 600 : end));
  return said || unescape(/title\s*=\s*["']([^"']*)/iu.exec(spot.tag)?.[1] ?? '').trim();
};

/** 링크를 감싼 가장 가까운 표 줄이나 목록 줄. */
function around(page, at) {
  let best = null;
  for (const name of ['tr', 'li']) {
    const open = Math.max(page.lastIndexOf('<' + name + ' ', at), page.lastIndexOf('<' + name + '>', at));
    if (open < 0 || page.slice(open, at).includes('</' + name)) continue;
    const close = page.indexOf('</' + name, at);
    if (close > 0 && close - open < 12000 && (!best || open > best[0])) best = [open, close];
  }
  return best && page.slice(...best);
}
