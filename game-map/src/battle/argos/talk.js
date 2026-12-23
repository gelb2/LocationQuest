// 정본: [전차 위 말풍선](../../../../game-mode/README.md#전차-위-말풍선)
import { letterPace } from '../copy/index.js';

const heading = /^>\s*\[?(?:CACHE_FRAGMENT|AUDIO_TRANSCRIPT)\b/;
const spoken = /^>\s*(?:(USER|SYS)|\[(USER|면접관|화자 [A-Z])\])\s*:\s*(.*)$/;
const titleOf = line => /^>\s*\[?((?:CACHE_FRAGMENT|AUDIO_TRANSCRIPT).*?)\]?\s*:?$/.exec(line)?.[1];

/** 언어를 나누기 전에 저장한 작전 로그에서 USER·SYS 대화와 조각 제목을 뗀다. at 은 그 앞까지 찍은 왼쪽 로그의 줄 수다. */
export function splitTalk(lines) {
  const log = [], talks = [];
  let talk, title = '', open = false;
  for (const line of lines) {
    const said = spoken.exec(line);
    if (heading.test(line)) { talk = undefined; title = titleOf(line); open = true; continue; }
    if (said) {
      if (!talk) talks.push(talk = { title, at: log.length, lines: [] });
      talk.lines.push({ who: said[1] ?? said[2], text: said[3] });
      open = true;
      continue;
    }
    // 대화 바로 뒤에 흘린 혼잣말과 끝 표시는 그 조각의 마지막 줄이다.
    if (open && talk && /^>\s*\.\.\./.test(line)) { talk.lines.push({ who: '', text: line.replace(/^>\s*/, '') }); continue; }
    talk = undefined; open = false;
    if (line.startsWith('[')) title = line.slice(1, -1).split('//').at(-1).trim();
    log.push(line);
  }
  return { log, talks };
}

/** 언어마다 따로 쓴 묶음은 대화를 미리 나눠 둔다. 정해진 화자가 아니면 적힌 이름이 그대로 화자다. */
export function layTalk(lines, who) {
  const log = [], talks = [];
  for (const line of lines) {
    if (typeof line === 'string') { log.push(line); continue; }
    talks.push({ title: line.talk, at: log.length, lines: line.lines.map(([speaker, text]) => ({
      who: speaker === 'self' ? '' : who[speaker] ?? speaker,
      tone: speaker === 'self' || who[speaker] ? speaker : 'other', text,
    })) });
  }
  return { log, talks };
}

const sheet = { lines: 3, letters: 110 };
/** 장소·이동 기록 한 벌을 말풍선 여러 장으로 나눈다. 머리줄은 제목이 되고, 로그 줄은 세 줄까지 한 장에 모은다. 줄의 순서는 그대로다. */
export function layPages(lines, who, room = sheet.letters / letterPace()) {
  const pages = [];
  let title = '', open;
  for (const line of lines) {
    if (typeof line !== 'string') {
      const [talk] = layTalk([line], who).talks;
      for (const said of talk.lines) pages.push({ title: talk.title, line: said });
      open = undefined;
      continue;
    }
    if (line.startsWith('[')) { title = line.slice(1, -1); open = undefined; continue; }
    const text = line.replace(/^>/, '').trim();
    if (!text) continue;
    if (open && open.count < sheet.lines && open.line.text.length + text.length < room) { open.line.text += '\n' + text; open.count++; } else pages.push(open = { title, count: 1, line: { who: '', tone: 'log', text } });
  }
  return pages;
}

export const talkRecord = ({ title, lines }) => [title, ...lines.map(({ who, text }) => who ? `${who}: ${text}` : text)].join('\n');

const letter = 28;
/** 글자를 찍는 시간과 다 읽을 때까지 띄워 두는 시간. */
export const talkTime = (text, pace = 1) => ({ typing: text.length * letter * pace, hold: Math.max(1500, text.length * 85 * pace) });

/** 말풍선 앞에 전차 위에서 한 칸씩 찼다가 줄어드는 전파 칸 수와 한 칸의 시간. */
export const signal = { levels: [1, 2, 3, 4, 3, 2, 1, 0], beat: 150, hold: 900 };
export const signalTime = signal.levels.length * signal.beat;

/** 말풍선 차례. 폭발이나 왼쪽 로그와 따로 흐르고, 한 장을 다 읽을 시간이 지나야 다음 장으로 넘어간다.
 * 기록 한 벌마다 전파 칸이 찼다가 줄고, 다시 받는다는 말을 먼저 띄운 뒤 첫 장을 연다. `notice` 는 그 말이다. */
export function talkTrack(view, notice) {
  const waiting = [], opening = { who: '', tone: 'log', text: '' };
  let talk, index = 0, clock = 0, shown = -1, time, pace = 1, level = -1;
  const pageAt = () => index < 0 ? opening : talk[index].line;
  function open() {
    const line = pageAt();
    pace = letterPace();
    time = talkTime(line.text, pace); clock = 0; shown = -1;
    if (index < 0) time.hold = signal.hold;
    view.talkOpen?.(talk[Math.max(0, index)].title, line, index, talk.length);
  }
  function tune(next) { if (next !== level) view.talkSignal?.(level = next); }
  return {
    get busy() { return Boolean(talk) || waiting.length > 0; },
    push(next) { waiting.push(next); },
    clear() { waiting.length = 0; tune(-1); if (talk) view.talkClose?.(); talk = undefined; },
    step(dt) {
      if (!talk) {
        if (!waiting.length) return;
        talk = waiting.shift(); index = -2; clock = 0;
      } else clock += dt;
      if (index === -2) {
        const step = Math.floor(clock / signal.beat);
        if (step < signal.levels.length) { tune(signal.levels[step]); return; }
        tune(-1);
        opening.text = notice();
        index = -1;
        open();
      }
      const { text } = pageAt();
      const chars = Math.min(text.length, 2 * Math.floor(clock / letter / pace / 2) + 1);
      if (chars !== shown) { shown = chars; view.talkText?.(chars); }
      if (clock < time.typing + time.hold) return;
      if (++index < talk.length) { open(); return; }
      view.talkClose?.();
      talk = undefined;
    },
  };
}
