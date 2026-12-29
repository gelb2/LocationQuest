// 정본: [지도 전투](../../../../design/BATTLE-CANON.md#아르고스-기록)
// 왼쪽 로그와 말풍선. 기록을 차례대로 한 벌씩 찍고, 장소와 대화는 말풍선으로 넘긴다.
import { argosCopy, argosLine } from '../copy/argos.js';
import { strikeCopy } from '../copy/strike.js';
import { aside, later, pen, read, unlockLine } from './phrases.js';
import { language } from '../../shared/copy/index.js';
import { aloftRows, layPages, talkTrack } from './talk.js';

export function argosLog(view, now, random) {
  const logs = [], fieldLines = new Map(), fieldTimes = new Map(), hostileLogs = [];
  const talk = talkTrack(view, () => argosCopy().signal, random);
  let activeLog, boot, bootAt = Infinity, hostileBatch, talkedAt, aimed;
  /** `shelf` 는 기록 화면의 갈래다. 적 유닛과 차체 피격은 전투 무전, 그 밖의 줄은 작전 로그다. */
  function fieldLog(write, combat = false, shelf = 'log') {
    write = later(write);
    const line = read(write);
    if (!line) return;
    // 실제 거리와 피격 횟수가 다른 문구를 전투가 끝날 때까지 쌓아 두지 않는다.
    for (const [text, at] of fieldTimes) if (now() - at >= 5000) fieldTimes.delete(text);
    if (!fieldLines.has(line) && now() - (fieldTimes.get(line) ?? -Infinity) >= 5000) fieldLines.set(line, { lines: () => [read(write)], combat, shelf });
  }
  function flushHostiles() {
    if (!hostileBatch) return;
    const { count, met } = hostileBatch;
    const line = later(() => {
      const { countries, units } = argosCopy(), names = met.map(([country, name]) => `${countries[country] ?? country} / ${units[name] ?? name}`);
      if (count > 4) names[3] = '+' + (count - 3);
      return argosLine('hostile', { COUNT: count > 1 ? ' x' + count : '', NAMES: names.join(', ') });
    });
    if (line()) hostileLogs.push({ lines: () => [line()], combat: true, shelf: 'radio' });
    hostileBatch = undefined;
  }
  function hostileUnit(country, name) {
    if (!country || !name) return;
    if (hostileBatch && now() >= hostileBatch.until && !activeLog?.place && !logs.some(item => item.place)) flushHostiles();
    hostileBatch ??= { count: 0, met: [], until: now() + 4000 };
    hostileBatch.count++;
    if (hostileBatch.met.length < 4) hostileBatch.met.push([country, name]);
  }
  function takeLog(recall) {
    if (boot && now() >= bootAt) { logs.unshift(aside(boot)); boot = undefined; }
    if (logs.length) return logs.shift();
    const memory = talk.busy ? undefined : recall();
    if (memory) return memory;
    if (hostileBatch && now() >= hostileBatch.until) flushHostiles();
    if (hostileLogs.length) return hostileLogs.shift();
    if (!fieldLines.size) return;
    for (const [line, item] of fieldLines) {
      fieldLines.delete(line);
      fieldTimes.set(line, now());
      return item;
    }
  }
  /** 말풍선에 뜬 글은 뜨는 만큼 사용자·시스템 기록에 남는다. 한 벌이 한 묶음이고, 장이 넘어가면 그 묶음을 늘려 적는다.
   * 차례를 기다리다 걷힌 말풍선은 적지 않는다. */
  function readAloft(item) {
    const told = teller(item.lines);
    talk.push(() => layPages(read(item.lines), argosCopy().who, item), { recall: item.recall, urgent: item.urgent, first: item.first, wait: item.wait, ready: item.ready, read: item.read, told: item.opened ? rows => { item.opened(); told(rows); } : told, cue: item.cue });
  }
  function teller(lines) {
    let kept, furthest = 0;
    return rows => {
      // 멈췄다가 다시 연 장은 이미 적혀 있다.
      const text = aloftRows(read(lines), argosCopy().who, furthest = Math.max(furthest, rows)).join('\n');
      if (text === kept) return;
      view.record?.('talk', text, kept);
      kept = text;
    };
  }
  /** 떨어뜨릴 자리를 고르는 동안 말풍선 자리에 큰 글씨의 안내를 띄운다. `strike` 는 겨누는 타격이고, 바뀌면 안내도 바꾼다. */
  function aim(on, strike) {
    if (on === talk.standing && (!on || strike === aimed)) return;
    aimed = strike;
    const lines = () => [strikeCopy(strike).aim].filter(Boolean);
    talk.stand(on ? () => lines().map(text => ({ title: '', rows: 1, line: { who: '', tone: 'log', text, own: [false], large: true } })) : undefined, teller(lines));
  }
  /** 왼쪽 로그에 찍는 줄. 채팅은 말풍선에만 뜬다. */
  const written = item => read(item.lines).filter(line => typeof line === 'string' && line);
  /** `recall` 은 말풍선이 비었을 때 다음 기억의 기록을 준다. */
  function stepLog(recall) {
    if (!activeLog) {
      if (boot && now() < bootAt) return;
      const item = takeLog(recall);
      if (!item) return;
      const lines = written(item);
      const count = lines.reduce((sum, line) => sum + (line.startsWith('[') ? 0 : 1), 0);
      const each = item.duration ? item.duration / Math.max(1, count) : 575;
      activeLog = { ...item, write: item.lines, lines, tongue: language(), index: 0, each, at: now(), shown: -1 };
      // 말풍선으로 읽는 기록은 장소를 훑는 시간만 지킨다. 다음 이동은 이 시간이 끝나면 시작한다. 장소가 아닌 기록은 기다리지 않는다.
      if (item.aloft) { readAloft(item); activeLog.until = item.whole && !item.place ? now() : now() + (item.duration || each * count); } else view.logOpen();
    }
    const item = activeLog;
    if (item.aloft && now() < item.until) return;
    if (!item.aloft && item.tongue !== language()) {
      // 찍는 중에 언어를 바꾸면 남은 줄과 찍던 줄을 새 언어로 잇는다.
      item.tongue = language();
      item.lines = written({ lines: item.write });
      if (item.shown > 0) item.shown = 0;
    }
    if (!item.aloft) while (item.index < item.lines.length) {
      const line = item.lines[item.index];
      if (item.shown === -1) { const at = item.index; view.logLine(item.combat, () => written({ lines: item.write })[at]); }
      const elapsed = now() - item.at, duration = line.startsWith('[') ? 0 : item.each;
      const chars = duration ? Math.min(line.length, 1 + Math.floor(line.length * elapsed / duration)) : line.length;
      if (chars !== item.shown && (item.shown < 0 || chars === line.length || now() - item.wrote >= pen)) { item.shown = chars; item.wrote = now(); view.logText(chars === line.length ? line : line.slice(0, chars)); }
      if (now() < item.at + duration) return;
      item.index++;
      item.at += duration;
      item.shown = -1;
    }
    if (!item.aloft) {
      view.logClose();
      if (item.lines.length) view.record?.(item.shelf ?? 'log', item.lines.join('\n'));
    }
    activeLog = undefined;
    item.done?.();
    if (item.place && hostileBatch && !logs.some(next => next.place)) flushHostiles();
  }
  return {
    fieldLog, hostileUnit, read: readAloft, step: stepLog, aim,
    push(item) { logs.push(item); },
    /** 다음 차례로 끼운다. */
    next(item) { logs.unshift(item); },
    /** 읽거나 차례를 기다리는 말풍선이 있다. */
    /** 함께 열린 장은 한 말풍선에 적는다. */
    unlock(number) {
      const last = logs.at(-1);
      if (last?.unlock) last.unlock.push(number);
      else { const unlock = [number]; logs.push(aside(() => unlock.map(unlockLine), { unlock })); }
    },
    start(lines) { boot = lines; bootAt = 1000; },
    /** 화면을 덮은 글을 읽는 중이면 말풍선은 그 줄에서 기다린다. */
    speak(reading) {
      talk.step(reading || talkedAt === undefined ? 0 : now() - talkedAt, reading);
      talkedAt = now();
    },
    hush: talk.clear, retell: talk.retell,
    clear(fresh) {
      activeLog = undefined;
      logs.length = 0;
      talk.clear();
      if (fresh) { hostileBatch = undefined; hostileLogs.length = 0; fieldLines.clear(); }
    },
  };
}
