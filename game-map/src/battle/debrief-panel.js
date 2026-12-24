// 정본: [루프 결산 리포트](../../../design/BATTLE-CANON.md#루프-결산-리포트)
// 결산 판. 화면 요소는 여기서 한 번 만들고 값만 바꾼다. 신림동 도착의 판은 전투를 멈추지 않고, 중단·완파의 판은 고를 때까지 전투를 멈춘다.
import { clockText, killNames, loopTally, strikeNames, verdict } from './debrief.js';
import { language, placeName, relabel, say } from '../shared/copy/index.js';
import { argosCopy } from './copy/argos.js';

const titles = { arrived: '신림동 도착', destroyed: '전차 완파', aborted: '작전 중단' };
const killLabels = { mbt: 'MBT', ifv: 'IFV', heli: '헬기', jet: '전투기', infantry: '보병' };
const strikeLabels = { escortDeploy: '호위전차 투입', iffSpoof: '피아식별 반전', cruiseSalvo: '순항 미사일 살보', rodsFromGod: '신의 지팡이' };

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
 */
export function mountDebrief({ parent, field, navigation, halt, armory, resortie }) {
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
  const line = element('p', 'debrief-verdict', dialog);
  const foot = element('footer', '', dialog);
  const bay = word(element('button', '', foot), '무장고 이동');
  const again = word(element('button', '', foot), '재출격');
  const shut = word(element('button', '', foot), '닫기');
  parent.append(dialog);

  let active = false, waiting = false, missed = false, report, course, answer, retry;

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
    line.textContent = missed ? say('다음 회차를 열지 못했습니다. 다시 누르세요.') : verdict(report, argosCopy().debrief, language() === 'ja' ? '' : ' ');
  }

  /** 회차를 닫아 판에 올리고 다음 회차를 0부터 센다. */
  function show(endReason, modal) {
    drop();
    hide();
    missed = false;
    const plan = navigation.activePlan;
    // 복귀 중에 중단하면 달리던 코스가 없다.
    course = navigation.returning && endReason !== 'arrived' ? '' : navigation.plans?.find(each => each.id === plan)?.label ?? '직접 짜기';
    report = tally.report(endReason);
    tally.open();
    raise(modal);
  }
  /** 적어 둔 결산을 판에 올린다. */
  function raise(modal) {
    waiting = true;
    paint();
    relabel(dialog);
    // 뒤의 화면은 이 표지를 보고 비킨다.
    parent.setAttribute('data-debrief', modal ? 'modal' : 'open');
    if (modal) {
      dialog.setAttribute('data-modal', '');
      halt(true);
      dialog.showModal();
      dialog.focus({ preventScroll: true });
    } else {
      dialog.show();
      // 단추에 초점이 가면 주포를 쏘는 스페이스바가 단추를 누른다.
      if (dialog.contains(document.activeElement)) document.activeElement.blur();
    }
  }
  function hide(leave = false) {
    const modal = dialog.hasAttribute('data-modal'), done = answer;
    waiting = false;
    answer = undefined;
    dialog.removeAttribute('data-modal');
    parent.removeAttribute('data-debrief');
    if (dialog.open) dialog.close();
    if (modal) halt(false);
    done?.(leave);
  }

  /** 재출격을 그만두고 전투에 남는다. */
  function drop() {
    const dropped = retry;
    retry = undefined;
    dropped?.leave?.(false);
  }
  /** 재출격이 실패했다. 누르기 전의 판을 안내와 함께 다시 올린다. 이미 다른 회차가 달리면 올리지 않는다. */
  function fail(ticket) {
    if (retry !== ticket) return;
    if (!active || ticket.departed) { waiting = false; return drop(); }
    retry = undefined;
    missed = true;
    answer = ticket.leave;
    raise(ticket.modal);
  }

  const call = async run => run();
  const press = (button, run) => button.addEventListener('click', () => { button.blur(); run(); }, { signal });
  press(bay, () => {
    halt(true);
    // 중단·완파의 판은 무장고를 닫은 뒤에도 멈춘 채 남는다.
    const back = () => { if (!dialog.hasAttribute('data-modal')) halt(false); };
    call(armory).then(back, error => { console.error(error); back(); });
  });
  press(again, () => {
    const ticket = { modal: dialog.hasAttribute('data-modal'), leave: answer };
    answer = undefined;
    hide();
    retry = ticket;
    // 다음 회차를 열 때까지 출발지를 붙들어 둔다.
    waiting = true;
    call(navigation.nextSortie).then(operation => {
      if (retry !== ticket) return;
      if (!operation) return fail(ticket);
      ticket.opening = true;
      resortie(operation, () => fail(ticket));
    }).catch(error => { console.error(error); fail(ticket); });
  });
  press(shut, () => hide(true));
  // 고르지 않고 닫히지 않는다. Esc 는 명령 메뉴가 막고, 여기서는 브라우저의 닫기 신호를 막는다.
  dialog.addEventListener('cancel', event => event.preventDefault(), { signal });
  addEventListener('lq:argos-loop', () => { if (active) show('arrived', false); }, { signal });
  addEventListener('lq:argos-departed', () => { if (dialog.hasAttribute('data-modal')) return; if (retry) retry.departed = true; hide(); }, { signal });
  addEventListener('lq:language', () => { paint(); relabel(dialog); }, { signal });

  return {
    /** 판이 떠 있거나 재출격을 여는 중이다. 지도가 다음 출발지를 미리 짓는다. */
    get waiting() { return waiting; },
    /** 전투를 켤 때. `saved` 가 있으면 이어 세고, `fresh` 면 새 작전이라 0부터 센다. */
    start({ saved, fresh } = {}) {
      active = true;
      waiting = false;
      // 재출격이 새 회차로 이어졌다. 새 작전 없이 다시 켜지면 실패를 알리는 말을 기다린다.
      if (saved || fresh) { drop(); tally.open(saved); }
    },
    checkpoint: () => tally.checkpoint(),
    /** 사용자가 작전을 그만둔다. 판을 띄울 전투면 고른 뒤에 끝나는 약속을 낸다. 참이면 전투를 나간다. */
    abort() {
      if (!active || !navigation.plans) return undefined;
      show('aborted', true);
      return new Promise(resolve => { answer = resolve; });
    },
    stop() {
      active = false;
      // 재출격은 전투를 내려놓고 다시 켠다. 그동안은 답을 미룬다.
      if (!retry?.opening) drop();
      hide();
    },
    dispose() {
      active = false;
      drop();
      hide();
      scope.abort();
      dialog.remove();
    },
  };
}
