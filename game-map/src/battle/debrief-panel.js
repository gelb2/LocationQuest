// 정본: [루프 결산 리포트](../../../design/BATTLE-CANON.md#루프-결산-리포트)
// 결산 판. 화면 요소는 여기서 한 번 만들고 값만 바꾼다. 신림동 도착의 판은 전투를 멈추지 않고, 멈춤 화면의 나가기가 부른 판은 닫거나 나갈 때까지 전투를 멈춘다.
import { clockText, killNames, loopTally, strikeNames, verdict } from './debrief.js';
import { language, placeName, relabel, say } from '../shared/copy/index.js';
import { tapGuard } from './command-input.js';
import { argosCopy } from './copy/argos.js';
import { exits } from './exits.js';

const titles = { arrived: '신림동 도착', destroyed: '전차 완파', aborted: '작전 중단' };
const killLabels = { mbt: 'MBT', ifv: 'IFV', heli: '헬기', jet: '전투기', infantry: '보병' };
const strikeLabels = { escortDeploy: '호위전차 투입', iffSpoof: '피아식별 반전', cruiseSalvo: '순항 미사일 살보', rodsFromGod: '신의 지팡이', precisionStrike: '정밀공습' };

const element = (tag, className, parent) => {
  const made = document.createElement(tag);
  if (className) made.className = className;
  if (tag === 'button') made.type = 'button';
  parent?.append(made);
  return made;
};
const word = (made, text) => { made.dataset.say = text; made.textContent = say(text); return made; };

/**
 * `navigation` 은 코스 이름과 다음 회차의 작전을 준다. `halt(on)` 은 전투를 멈추고 잇는다. `armory()` 는 무장고를 열고 닫힐 때 끝나는 약속을 낸다.
 * `resortie(operation, failed)` 은 다음 회차를 을지로3가에서 연다. 열지 못하면 `failed()` 를 부른다.
 * `soon(나가기)` 는 나가기의 판이 떠 전투가 멈췄음을, 값이 없으면 그 판이 닫혔음을 알린다. 지도가 누르기 전에 준비한다.
 * `leave(나가기, { control, over, failed })` 는 전투를 끝내고 나간다. 화면이 바뀌기 앞서 `over()` 를, 나가지 못하면 `failed(글)` 을 부른다.
 */
export function mountDebrief({ parent, field, navigation, halt, armory, resortie, soon = () => {}, leave, taps = tapGuard() }) {
  const scope = new AbortController(), { signal } = scope;
  const tally = loopTally(field);
  const dialog = element('dialog');
  dialog.id = 'battle-debrief'; dialog.tabIndex = -1;
  dialog.setAttribute('aria-labelledby', 'debrief-title');
  const head = element('header', '', dialog);
  const title = element('h2', '', head), summary = element('p', '', head);
  title.id = 'debrief-title';
  const score = element('dl', 'debrief-score', dialog);
  const cell = label => {
    const box = element('div', '', score), name = element('dt', '', box);
    if (label === 'MBT' || label === 'IFV') name.textContent = label; else word(name, label);
    return element('dd', '', box);
  };
  const kills = killNames.map(name => cell(killLabels[name]));
  const buildings = cell('건물 파괴'), scrap = cell('획득 스크랩'), scrapCell = score.children[score.children.length - 1];
  const strikes = element('section', 'debrief-breach', dialog);
  word(element('h3', '', strikes), '전략 타격');
  const list = element('ul', '', strikes);
  const rows = strikeNames.map(name => {
    const row = element('li', '', list);
    word(element('span', '', row), strikeLabels[name]);
    return { used: element('b', '', row), killed: element('b', '', row) };
  });
  const line = element('p', 'debrief-verdict', dialog), note = element('p', 'debrief-note', dialog);
  const foot = element('footer', '', dialog);
  const bay = word(element('button', '', foot), '무장고 이동');
  const again = word(element('button', '', foot), '재출격');
  const shut = word(element('button', '', foot), '닫기'), go = element('button', 'debrief-go', foot);
  parent.append(dialog);

  // `chosen` 은 멈춤 화면에서 고른 나가기다. 신림동에 닿아 뜬 판에는 없다.
  let active = false, waiting = false, missed = '', busy = false, report, course, chosen, retry;

  function paint() {
    if (!report) return;
    title.textContent = say(titles[report.endReason]);
    summary.textContent = [course && placeName(course), clockText(report.elapsedSec), (report.distanceM / 1000).toFixed(1) + 'km'].filter(Boolean).join(' · ');
    killNames.forEach((name, i) => { kills[i].textContent = report.killsByKind[name]; });
    buildings.textContent = report.buildingsDestroyed;
    // 잔해를 적립하는 전투에서만 칸을 보인다.
    scrapCell.hidden = report.scrapEarned === undefined;
    scrap.textContent = report.scrapEarned ?? '';
    strikes.hidden = !report.breachUsed;
    score.toggleAttribute('data-alone', strikes.hidden);
    if (report.breachUsed) strikeNames.forEach((name, i) => {
      rows[i].used.textContent = say('{N}회', { N: report.breachUsed[name] });
      rows[i].killed.textContent = say('격파 {N}', { N: report.breachKills?.[name] ?? 0 });
    });
    bay.hidden = again.hidden = Boolean(chosen);
    note.hidden = go.hidden = !chosen;
    if (chosen) { word(go, exits[chosen].name); word(note, exits[chosen].tells); }
    line.textContent = missed ? say(missed) : verdict(report, argosCopy().debrief, language() === 'ja' ? '' : ' ');
  }

  /** 회차를 판에 올린다. 도착이면 그 자리에서 닫고 다음 회차를 0부터 센다. 멈춤 화면에서 부른 판은 닫고 이어서 싸울 수 있어 세던 값을 그대로 둔다. */
  function show(endReason, exit) {
    retry = undefined;
    hide();
    missed = '';
    chosen = exit;
    const plan = navigation.activePlan;
    // 복귀 중에 중단하면 달리던 코스가 없다.
    course = navigation.returning && endReason !== 'arrived' ? '' : navigation.plans?.find(each => each.id === plan)?.label ?? '직접 짜기';
    report = tally.report(endReason);
    if (!exit) tally.open();
    raise();
  }
  /** 적어 둔 결산을 판에 올린다. */
  function raise() {
    // 메인화면으로 나가도 다음 투입은 같은 출발지에서 한다.
    waiting = true;
    paint();
    relabel(dialog);
    // 뒤의 화면은 이 표지를 보고 비킨다.
    parent.setAttribute('data-debrief', chosen ? 'modal' : 'open');
    if (chosen) {
      dialog.setAttribute('data-modal', '');
      halt(true);
      dialog.showModal();
      dialog.focus({ preventScroll: true });
      taps.changed();
      soon(chosen);
    } else {
      dialog.show();
      // 단추에 초점이 가면 주포를 쏘는 스페이스바가 단추를 누른다.
      if (dialog.contains(document.activeElement)) document.activeElement.blur();
    }
  }
  function hide() {
    const modal = dialog.hasAttribute('data-modal');
    waiting = false;
    hold(false);
    dialog.removeAttribute('data-modal');
    parent.removeAttribute('data-debrief');
    if (dialog.open) dialog.close();
    if (modal) { soon(); halt(false); }
  }
  /** 고른 것을 여는 동안 판을 그대로 두고 다른 단추를 받지 않는다. */
  function hold(on) {
    busy = on;
    dialog.toggleAttribute('data-busy', on);
    if (on) go.setAttribute('aria-busy', 'true'); else go.removeAttribute('aria-busy');
  }
  /** 고른 것을 열지 못했다. 누르기 전의 판을 안내와 함께 돌려준다. */
  function back(text) {
    missed = text;
    hold(false);
    if (dialog.open) paint(); else raise();
  }
  /** 재출격이 실패했다. 이미 다른 회차가 달리면 판을 올리지 않는다. */
  function fail(ticket) {
    if (retry !== ticket) return;
    retry = undefined;
    if (!active || ticket.departed) { waiting = false; return; }
    chosen = ticket.exit;
    back('다음 회차를 열지 못했습니다. 다시 누르세요.');
  }

  const call = async run => run();
  function sortie() {
    const ticket = retry = { exit: chosen };
    // 멈춤 화면에서 부른 판은 길을 찾는 동안 띄워 둔다. 먼저 닫으면 멈춤 화면이 다시 보인다.
    if (chosen) hold(true); else hide();
    // 다음 회차를 열 때까지 출발지를 붙들어 둔다.
    waiting = true;
    call(navigation.nextSortie).then(operation => {
      if (retry !== ticket) return;
      if (!operation) return fail(ticket);
      ticket.opening = true;
      if (dialog.open) hide();
      waiting = true;
      resortie(operation, () => fail(ticket));
    }).catch(error => { console.error(error); fail(ticket); });
  }
  function depart() {
    if (chosen === 'resortie') return sortie();
    hold(true);
    leave(chosen, { control: go, over: hide, failed(text = '') { if (active && (text || dialog.open)) back(text); } });
  }
  const press = (button, run) => button.addEventListener('click', () => { if (busy || !taps.accepts()) return; button.blur(); run(); }, { signal });
  dialog.addEventListener('pointerdown', taps.press, { capture: true, signal });
  press(bay, () => {
    halt(true);
    call(armory).catch(console.error).then(() => halt(false));
  });
  press(again, sortie);
  press(go, depart);
  press(shut, hide);
  // Esc 는 `닫기` 와 같다. 고른 것을 여는 동안에는 닫히지 않는다.
  dialog.addEventListener('cancel', event => { event.preventDefault(); if (!busy) hide(); }, { signal });
  // 크롬은 Esc 를 거듭 누르면 묻지 않고 판을 닫는다.
  dialog.addEventListener('close', () => { if (!dialog.open && dialog.hasAttribute('data-modal')) hide(); }, { signal });
  addEventListener('lq:argos-loop', () => { if (active) show('arrived'); }, { signal });
  addEventListener('lq:argos-departed', () => { if (dialog.hasAttribute('data-modal')) return; if (retry) retry.departed = true; hide(); }, { signal });
  addEventListener('lq:language', () => { paint(); relabel(dialog); }, { signal });

  return {
    /** 다음 회차나 메인화면으로 갈 판이 떠 있거나 재출격을 여는 중이다. 지도가 다음 출발지를 미리 짓는다. */
    get waiting() { return waiting; },
    /** 전투를 켤 때. `saved` 가 있으면 이어 세고, `fresh` 면 새 작전이라 0부터 센다. */
    start({ saved, fresh } = {}) {
      active = true;
      waiting = false;
      // 재출격이 새 회차로 이어졌다. 새 작전 없이 다시 켜지면 실패를 알리는 말을 기다린다.
      if (saved || fresh) { retry = undefined; tally.open(saved); }
    },
    checkpoint: () => tally.checkpoint(),
    /** 멈춤 화면에서 나가기를 골랐다. 회차가 없는 도시는 결산 없이 나간다. `control` 은 누른 단추다. */
    abort(exit, control) {
      if (!active || !Object.hasOwn(exits, exit)) return;
      if (navigation.plans) show('aborted', exit); else leave(exit, { control });
    },
    stop() {
      active = false;
      // 재출격은 전투를 내려놓고 다시 켠다. 다시 켜지 못하면 판을 돌려준다.
      if (!retry?.opening) retry = undefined;
      hide();
    },
    dispose() {
      active = false;
      retry = undefined;
      hide();
      scope.abort();
      dialog.remove();
    },
  };
}
