// 정본: [전차 위 말풍선](../../../../design/BATTLE-CANON.md#전차-위-말풍선)
import { language, letterPace, say } from '../../shared/copy/index.js';
import { isOwn } from '../../shared/copy/own.js';

/** 언어마다 따로 쓴 묶음은 대화를 미리 나눠 둔다. 정해진 화자가 아니면 적힌 이름이 그대로 화자다. */
export function layTalk(lines, who) {
  const log = [], talks = [];
  for (const line of lines) {
    if (typeof line === 'string') { if (line) log.push(line); continue; }
    talks.push({ title: line.talk, at: log.length, lines: line.lines.map(([speaker, text]) => ({
      who: speaker === 'self' ? '' : who[speaker] ?? speaker,
      tone: speaker === 'self' || who[speaker] ? speaker : 'other', text,
    })) });
  }
  return { log, talks };
}

/** 말풍선으로 읽는 기록 한 벌을 적힌 차례대로 편 줄. 앞의 `count` 줄만 고르면 거기까지 읽은 기록이다. */
export function aloftRows(lines, who, count = Infinity) {
  const rows = [];
  for (const line of lines) {
    if (typeof line === 'string') { if (line) rows.push(line); } else rows.push(...talkRows(layTalk([line], who).talks[0]));
  }
  return rows.slice(0, count);
}

// 휴대폰은 말풍선이 설 높이가 낮아 한 장에 덜 담는다.
const sheet = { lines: 3, letters: 110, phone: 64, whole: 4, rows: 8 };
const onPhone = () => globalThis.document?.body?.dataset.device === 'phone';
export const sheetRoom = (phone = onPhone()) => (phone ? sheet.phone : sheet.letters) / letterPace();
// 끊을 자리: 문장 끝, 쉼표 뒤, 낱말 사이의 차례로 고른다.
const breaks = [/[.!?。！？]['"”’)\]」』]*(?:\s+|$)|[。！？][」』]*/g, /[,;:、，](?:\s+|$)|、/g, /\s+/g];
/** 한 장을 넘는 줄을 고른 길이로 나눈다. 글자는 바꾸지 않고, 이은 자리의 띄어쓰기만 장이 넘어가며 사라진다. */
export function splitLine(text, room) {
  const parts = Math.ceil(text.length / room);
  if (parts < 2) return [text];
  const least = text.length - (parts - 1) * room, aim = text.length / parts;
  let cut;
  for (const kind of breaks) {
    for (const found of text.matchAll(kind)) {
      const at = found.index + found[0].length;
      if (at < text.length && at <= room && at >= least && (cut === undefined || Math.abs(at - aim) < Math.abs(cut - aim))) cut = at;
    }
    if (cut) break;
  }
  cut ??= Math.floor(room);
  return [text.slice(0, cut).trimEnd(), ...splitLine(text.slice(cut).trimStart(), room)];
}
/** 티커 한 장에 담는 줄 수. */
export const tickerRows = 4;
// 티커를 끊을 자리: 문장 끝, 쉼표나 줄바꿈, 낱말 사이. 독일어의 '3. Dezember'처럼 숫자 뒤의 점은 문장 끝으로 보지 않는다.
const tickerBreaks = [/(?:(?<!\d)\.|[!?。！？])['"”’)\]」』]*(?:\s+|$)|[。！？][」』]*/g, /[,;:、，](?:\s+|$)|、|\n\s*/g, /\s+/g];
/** 티커의 글을 네 줄씩 나눈다. `lineOf(i)` 는 나누지 않고 폈을 때 i번째 글자가 놓인 줄이다. 글자는 바꾸지 않고, 나눈 자리의 띄어쓰기만 사라진다. */
export function tickerPages(text, lineOf) {
  const pages = [], stop = text.trimEnd().length;
  let from = text.length - text.trimStart().length;
  while (from < stop) {
    const first = lineOf(from), within = end => lineOf(end - 1) - first < tickerRows;
    let cut = within(stop) ? stop : 0;
    for (const kind of tickerBreaks) {
      if (cut) break;
      for (const found of text.matchAll(kind)) {
        const at = found.index + found[0].length, end = text.slice(0, at).trimEnd().length;
        if (end <= from) continue;
        if (at >= stop || !within(end)) break;
        cut = at;
      }
    }
    // 끊을 자리가 없는 긴 낱말은 넷째 줄 끝에서 끊는다.
    if (!cut) for (cut = from + 1; cut < stop && within(cut + 1);) cut++;
    pages.push(text.slice(from, cut).trimEnd());
    from = cut + text.slice(cut).length - text.slice(cut).trimStart().length;
  }
  return pages;
}
// 머리말 자리: '[...]' 한 줄. 깨진 재진입 기록은 '>' 뒤에 온다.
const banner = line => line.startsWith('[') || /^>\s*\[[^\]]*\]$/.test(line);
/** 제목과 장 표시 없이 말만 한 장에 담는다. `speakers` 는 줄마다 말하는 이다. 한 장을 넘으면 없다. */
function barePage(lines, who, room) {
  const said = layTalk(lines, who).talks.flatMap(talk => talk.lines), text = said.map(line => line.text).join('\n');
  if (!said.length || said.length > sheet.rows || text.length > room) return;
  return { title: '', rows: said.length, line: { who: '', tone: 'log', text, own: said.map(line => line.tone === 'self'), speakers: said.map(line => line.who) } };
}
/** 기록 한 벌을 말풍선 여러 장으로 나눈다. 머리줄은 제목이 되고, 머리줄이 없는 장의 제목은 그 줄이 남는 기록 갈래 이름이다.
 * 로그 줄은 세 줄까지 한 장에 모으고, 한 장을 넘는 줄은 문장 끝에서 다음 장으로 넘긴다. 줄의 순서는 그대로다. `line.own` 은 줄마다 아르고스의 혼잣말인지를 담는다.
 * `bare` 인 벌은 머리줄 없는 대화다. `rows` 는 그 장까지 보인 기록의 줄 수다(aloftRows). `whole` 인 벌은 휴대폰 밖에서 여덟 줄과 네 장 몫의 글자까지 한 장이고, 넘으면 다른 벌처럼 나눈다. `irregular` 는 글자를 고쳐 찍고, `cursor` 는 마지막 밑줄을 깜박인다. */
export function layPages(lines, who, { whole, irregular, cursor, bare } = {}, room = sheetRoom(), phone = onPhone()) {
  const plain = bare && barePage(lines, who, room);
  if (plain) return [plain];
  // 휴대폰에서는 긴 말풍선이 전차를 덮는다. 한 장짜리 벌도 다른 기록처럼 나눈다.
  let single = whole && !phone;
  const pages = [];
  let title = '', open, rows = 0;
  if (single) {
    const said = lines.filter(line => typeof line === 'string' && !banner(line)).map(line => line.replace(/^>/, '').trim()).filter(Boolean);
    single = said.length <= sheet.rows && said.join('\n').length <= room * sheet.whole;
  }
  for (const line of lines) {
    if (typeof line !== 'string') {
      const [talk] = layTalk([line], who).talks;
      if (talk.title) rows++;
      for (const said of talk.lines) {
        rows++;
        for (const text of splitLine(said.text, room)) pages.push({ title: talk.title, rows, line: { ...said, text, own: [said.tone === 'self'] } });
      }
      open = undefined;
      continue;
    }
    if (line) rows++;
    if (banner(line)) { title = line.replace(/^>\s*/, '').slice(1, -1); open = undefined; continue; }
    const said = line.replace(/^>/, '').trim();
    if (!said) continue;
    for (const text of single ? [said] : splitLine(said, room)) {
      if (open && (single || (open.count < sheet.lines && open.line.text.length + text.length < room))) { open.line.text += '\n' + text; open.line.own.push(isOwn(line)); open.count++; open.rows = rows; continue; }
      pages.push(open = { title: title || say('작전 로그'), rows, count: 1, line: { who: '', tone: 'log', text, own: [isOwn(line)] } });
      if (irregular) open.line.irregular = true;
    }
  }
  if (pages.length) pages.at(-1).rows = rows;
  // 깜박이는 밑줄은 끝 장에만 남는다.
  if (cursor && open) open.line.cursor = true;
  return pages;
}

const talkRows = ({ title, lines }) => [...title ? [title] : [], ...lines.map(({ who, text }) => who ? `${who}: ${text}` : text)];
export const talkRecord = talk => talkRows(talk).join('\n');

const letter = 28;
/** 글자를 찍는 시간과 다 읽을 때까지 띄워 두는 시간. */
export const talkTime = (text, pace = 1) => ({ typing: text.length * letter * pace, hold: Math.max(1500, text.length * 85 * pace) });

/** 말풍선 앞에 전차 위에서 한 칸씩 찼다가 줄어드는 전파 칸 수와 한 칸의 시간. */
export const signal = { levels: [1, 2, 3, 4, 3, 2, 1, 0], beat: 150, hold: 900 };
export const signalTime = signal.levels.length * signal.beat;

/** 글자가 깨진 기록의 타자. 30~180ms 간격으로 찍다가 한 글자를 지웠다 다시 찍는다. [시각, 보이는 글자 수]의 줄이다. */
export function typingTrack(length, random) {
  const track = [[0, 1]], correction = 4 + Math.floor(random() * Math.max(1, length - 4));
  let at = 0;
  const type = chars => { at += 30 + Math.floor(random() * 151); track.push([at, chars]); };
  for (let chars = 2; chars <= length; chars++) {
    type(chars);
    if (chars === correction && chars < length) { type(chars - 1); type(chars); }
  }
  return track;
}

// 읽는 줄이 하나씩 뜨는 간격, 혼잣말 앞에 멈추는 시간과 잇따른 혼잣말 사이의 시간, 한 글자의 가장 짧은 간격.
export const mind = { scan: 90, pause: 450, breath: 200, floor: 12 };

/** 한 장을 찍는 차례. [시각, 보이는 글자 수, 줄, 혼잣말을 찍는 중]의 줄과 다 찍는 시각이다.
 * 읽는 줄은 통째로 빠르게 뜨고, 혼잣말은 멈춘 뒤 고르지 않게 찍는다. 혼잣말 한 줄은 멈춘 시간까지 같은 길이를 고르게 찍던 시간에 맞춘다. */
export function talkScore({ text, own = [], irregular }, pace = 1, random = Math.random) {
  const rows = text.split('\n'), track = [];
  let at = 0, start = 0;
  for (const [row, words] of rows.entries()) {
    const end = start + words.length;
    if (!own[row]) { track.push([at, end, row, false]); at += mind.scan; }
    else {
      const pause = own[row - 1] ? mind.breath : mind.pause;
      track.push([at, start, row, true]);
      at += pause;
      if (irregular) {
        const broken = typingTrack(words.length, random);
        for (const [time, chars] of broken) track.push([at + time, start + chars, row, true]);
        at += broken.at(-1)[0];
      } else {
        const weights = Array.from({ length: words.length }, () => .4 + random() * 1.2);
        const spent = Math.max(words.length * mind.floor, words.length * letter * pace - pause);
        const whole = weights.reduce((sum, weight) => sum + weight, 0);
        let sum = 0;
        for (let i = 0; i < words.length; i++) {
          sum += weights[i];
          track.push([at + Math.round(spent * sum / whole), start + i + 1, row, true]);
        }
        at += spent;
      }
    }
    start = end + 1;
  }
  track.push([at, text.length, rows.length - 1, false]);
  return { track, typing: at };
}

/** 말풍선 차례. 폭발이나 왼쪽 로그와 따로 흐르고, 한 장을 다 읽을 시간이 지나야 다음 장으로 넘어간다.
 * 지난 기록(`recall`)은 전파 칸이 찼다가 줄고, 다시 받는다는 말을 먼저 띄운 뒤 첫 장을 연다. `notice` 는 그 말이다.
 * 방송에 딸린 벌(`urgent`)은 읽던 장을 멈추고 바로 끼어들고, 멈춘 장을 처음부터 다시 띄운 뒤 잇는다. `read` 는 마지막 장을 닫은 뒤 부른다.
 * 장은 적는 함수로도 받는다. 언어가 바뀌었으면 다음 장을 열 때 새 언어로 다시 나누고, 읽은 만큼의 자리에서 잇는다.
 * 장이 열릴 때마다 그 장까지의 줄 수로 `told` 를 부른다. 화면에 뜨지 않은 장은 기록에 적지 않는다.
 * 타격의 알림(`first`)은 떠 있는 방송의 벌도 멈추고 끼어들고, `wait` 가 있으면 그만큼 비워 둔 뒤 연다.
 * `stand` 는 답을 기다리는 동안 떠 있는 말풍선이다. 거두면 멈춘 벌이 이어진다.
 * `cue` 가 있는 벌은 여는 순간 함께 낼 방송을 부른다. 방송 자리가 비지 않아 false 를 받으면 기다린다. */
export function talkTrack(view, notice, random = Math.random) {
  const waiting = [], urgent = [], opening = { who: '', tone: 'log', text: '' };
  let set, paused, standing = false, clock = 0, shown, time, pace = 1, level = -1, track, beat = 0;
  const pageAt = () => set.index < 0 ? opening : set.pages[set.index].line;
  /** 언어가 바뀐 벌의 장을 다시 나눈다. */
  function relay() {
    if (!set.lay || set.tongue === language()) return;
    const before = set.pages.length;
    set.pages = set.lay();
    set.tongue = language();
    // 새 언어에서 지운 글이면 장이 없다. 부르는 쪽이 벌을 닫는다.
    if (set.index > 0) set.index = Math.max(0, Math.min(set.pages.length - 1, Math.floor(set.index * set.pages.length / before)));
  }
  function open() {
    const line = pageAt();
    pace = letterPace();
    time = talkTime(line.text, pace); clock = 0; shown = undefined; beat = 0;
    // 움직임 줄이기에서는 찍지 않고 바로 보인다.
    if (view.still?.()) track = [[0, line.text.length, line.text.split('\n').length - 1, false]];
    else ({ track } = talkScore(line, pace, random));
    time.typing = track.at(-1)[0];
    if (set.index < 0) time.hold = signal.hold;
    view.talkOpen?.(set.pages[Math.max(0, set.index)].title, line, set.index, set.stands ? 0 : set.pages.length);
    if (set.index >= 0) set.told?.(set.pages[set.index].rows);
  }
  function tune(next) { if (next !== level) view.talkSignal?.(level = next); }
  /** 읽던 벌을 멈춘다. 방송에 딸린 벌은 `after` 번째 차례로 돌아간다. */
  function hold(after) {
    tune(-1);
    view.talkClose?.();
    if (set.urgent) urgent.splice(after, 0, set); else paused = set;
    set = undefined;
  }
  return {
    get standing() { return standing; },
    /** 답을 기다리는 말풍선을 띄우고, `lay` 가 없으면 바로 거둔다. */
    stand(lay, told) {
      standing = Boolean(lay);
      if (set?.stands) { view.talkClose?.(); set = undefined; }
      const pages = lay?.();
      if (!pages?.length) return;
      if (set) hold(0);
      set = { pages, lay, tongue: language(), index: 0, stands: true, told };
      open();
    },
    get busy() { return Boolean(set || paused) || waiting.length > 0 || urgent.length > 0; },
    push(pages, { recall, urgent: now, first, wait, ready, read, told, cue } = {}) {
      const lay = typeof pages === 'function' ? pages : undefined;
      if (lay) pages = lay();
      // 말풍선을 지운 자리의 짝인 방송은 차례를 지켜 혼자 나간다.
      if (!pages.length && !cue) { read?.(); return; }
      const item = { pages, lay, tongue: language(), index: recall ? -2 : 0, urgent: now, first, wait, ready, read, told, cue };
      if (first) urgent.unshift(item); else (now ? urgent : waiting).push(item);
    },
    clear() { waiting.length = urgent.length = 0; standing = false; tune(-1); if (set) view.talkClose?.(); set = paused = undefined; },
    /** 언어를 바꾸면 떠 있는 장을 새 언어로 다시 연다. 지금 언어에 없는 글은 다음 걸음에서 닫는다. */
    retell() {
      if (!set || set.index < 0) return;
      relay();
      if (set.pages.length) open();
    },
    /** `held` 는 화면을 덮은 글을 읽는 중이다. 그동안 열면 짝인 방송이 보이지 않는 채로 지나가 기다린다. */
    step(dt, held) {
      // 읽는 화면을 덮은 동안(dt 0)에는 장을 바꾸지 않는다.
      if (set && dt > 0 && !set.stands && urgent.length && (!set.urgent || urgent[0].first)) hold(1);
      if (!set) {
        // 타격의 알림은 무전이 뒤따르므로 화면을 덮은 글을 다 읽은 뒤에 연다.
        if (urgent[0]?.first && held) return;
        if (urgent[0]?.ready && (held || !urgent[0].ready())) return;
        if (urgent[0]?.wait > 0) { urgent[0].wait -= dt; return; }
        set = urgent.shift() ?? paused;
        if (!set && !held && waiting.length && (!waiting[0].cue || waiting[0].cue())) set = waiting.shift();
        if (!set) return;
        if (set === paused) paused = undefined;
        set.first = false;
        relay();
        if (!set.pages.length) { const { read } = set; set = undefined; read?.(); return; }
        clock = 0;
        if (set.index !== -2) open();
      } else clock += dt;
      if (set.index === -2) {
        const step = Math.floor(clock / signal.beat);
        if (step < signal.levels.length) { tune(signal.levels[step]); return; }
        tune(-1);
        opening.text = notice();
        relay();
        set.index = opening.text || !set.pages.length ? -1 : 0;
        open();
      }
      while (beat + 1 < track.length && track[beat + 1][0] <= clock) beat++;
      const [, chars, row, writing] = track[beat], mark = chars * 64 + row * 2 + writing;
      if (mark !== shown) { shown = mark; view.talkText?.(chars, row, writing); }
      if (set.stands || clock < time.typing + time.hold) return;
      set.index++;
      const last = set.index >= set.pages.length;
      if (!last) relay();
      const done = last || !set.pages.length;
      if (!done && (set.urgent || !urgent.length)) { open(); return; }
      view.talkClose?.();
      const closed = set;
      set = undefined;
      if (done) closed.read?.();
      else paused = closed;
    },
  };
}
