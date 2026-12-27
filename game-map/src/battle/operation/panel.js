// 정본: [목적지와 경유지](../../../../design/BATTLE-CANON.md#목적지와-경유지)
// 길마다의 단추와 고른 길을 적는 기록 줄.
import { routeDistance } from '../argos-plans.js';
import { argosLine } from '../copy/argos.js';
import { placeName, say, stopCount } from '../../shared/copy/index.js';
import { operationLog } from '../operation-plan.js';
import { courseTitle } from '../course-title.js';

// 첫 pointerdown이 초읽기를 멈추면서 길 목록을 다시 그린다. 누른 글 노드를
// 그때 바꾸면 WebKit은 같은 자리에서 손을 떼도 click을 보내지 않는다.
function describe(node, text) {
  if (node.textContent === text) return;
  if (node.firstChild) node.firstChild.data = text;
  else node.textContent = text;
}

/** `quiet()` 는 초읽기가 끝나 기록 줄에 고른 길을 적어도 되는가, `grown()` 은 기록 줄의 높이가 바뀐 뒤 할 일이다. */
export function operationPanel({ find, draft, answers, saved, quiet, select, grown }) {
  const log = find('.operation-log'), go = find('[data-go]'), originButton = find('[data-origin]'), clear = find('[data-clear]');
  const choices = draft.choices.map(choice => {
    const button = document.createElement('button');
    button.type = 'button'; button.dataset.plan = choice.id;
    if (choice.own) button.dataset.own = '';
    const name = document.createElement('b'), detail = document.createElement('span'), list = document.createElement('small');
    courseTitle(name, choice); button.append(name, detail, list); find('.operation-plans').append(button);
    button.addEventListener('click', () => select(choice.id));
    return { button, detail, list };
  });
  let tall = 0, said, seen;
  /** 새로 고른 길이 목록에서 가려져 있으면 보이는 자리까지 민다. */
  function reveal() {
    if (seen === draft.at) return;
    seen = draft.at;
    const list = find('.operation-plans'), { offsetTop: top, offsetHeight: height } = choices[seen].button;
    if (top < list.scrollTop || top + height > list.scrollTop + list.clientHeight) list.scrollTop = top;
  }
  /** 누르는 순간 떠나지 못하는 까닭. */
  function waiting() {
    const NAME = placeName(draft.origin.name);
    if (answers.elsewhere) return ['> ' + say('화면을 누르면 {NAME} 준비를 시작합니다', { NAME })];
    return answers.landing.busy ? ['> ' + say('{NAME} 준비 중', { NAME })] : [];
  }
  function write(...given) {
    const lines = [...new Set([...given, ...waiting()])];
    if (said === lines.join('\n')) return;
    said = lines.join('\n');
    log.replaceChildren(...lines.map(line => { const row = document.createElement('div'); row.textContent = line; return row; }));
    if (log.offsetHeight !== tall) { tall = log.offsetHeight; grown(); }
  }
  function showSelection() {
    if (answers.failed || answers.landing.failed || !quiet()) return;
    const metres = answers.row()?.metres, { origin } = draft;
    write(...Number.isFinite(metres) ? operationLog({ origin, names: answers.plans[draft.at].stops.map(stop => stop.name), metres })
      : [argosLine('origin', { NAME: placeName(origin.name) })]);
  }
  return {
    write, showSelection,
    /** 고른 자리를 지은 만큼 출발 단추 아래 줄을 채운다. */
    fill(part) { go.style.setProperty('--ready', String(part)); },
    draw() {
      const { rows, plans, failed } = answers;
      clear.hidden = !draft.customMode;
      originButton.setAttribute('aria-pressed', String(!draft.customMode));
      if (saved()) {
        find('[data-resume]').setAttribute('aria-pressed', String(draft.resumed));
        find('[data-fresh]').setAttribute('aria-pressed', String(draft.fresh));
      }
      find('.operation-edit strong').textContent = placeName(draft.origin.name);
      for (const [i, { button, detail, list }] of choices.entries()) {
        const stops = plans[i].stops, metres = rows?.[i]?.metres;
        button.setAttribute('aria-pressed', String(i === draft.at));
        describe(detail, Number.isFinite(metres) ? routeDistance(metres) + ' · ' + stopCount(stops.length) : say(rows || failed ? '경로 없음' : '계산 중'));
        describe(list, stops.map(stop => placeName(stop.name)).join(' → '));
      }
      if (choices.length > 4) reveal();
      const { landing } = answers;
      // 짓는 동안에도 누를 수 있다. 누른 것을 기억했다가 다 지으면 떠난다.
      go.disabled = landing.failed || !Number.isFinite(answers.row()?.metres);
      go.setAttribute('aria-busy', String(landing.busy));
      showSelection();
    },
  };
}
