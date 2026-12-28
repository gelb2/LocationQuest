// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
import { addChoices } from './command/choices.js';
import { commandFinger } from './command/finger.js';
import { commandKeys } from './command/keys.js';
import { makeCommand } from './command/model.js';
import { commandPage, directionCells } from './command/page.js';
import { commandPainter } from './command/paint.js';
import { weaponList } from './command/weapons.js';
import { tapGuard } from './command-input.js';

export { makeCommand };

// 창을 다시 만들면 이전 명령의 경로·콜백을 새 조작판에 넘기지 않는다.
let activeCommand = makeCommand();
export { activeCommand as command };

/** `leave(나가기, 단추)` 는 멈춤 화면에서 전투를 끝내는 단추를 누른 것이다. */
export function mountCommand(field, panel, restore, pause, navigation, archive, armory, leave) {
  const controller = new AbortController(), { signal } = controller, { records } = field;
  const hud = document.getElementById('battle-hud');
  // 앞 화면과 다음 화면의 칸이 같은 자리에 있다. 칸을 눌러 화면이 바뀌면 두 번 누른 둘째 누름을 흘려보낸다.
  const taps = tapGuard();
  const page = commandPage({ records, armory, leave: (exit, control) => { if (taps.accepts()) leave(exit, control); }, resorties: Boolean(navigation.plans), signal }), { menu, sound } = page;
  // 결산 판을 닫은 자리에도 멈춤 화면의 칸이 있다.
  document.getElementById('battle-debrief')?.addEventListener('close', taps.changed, { signal });
  menu.addEventListener('pointerdown', taps.press, { capture: true, signal });
  const tapped = run => value => {
    if (!taps.accepts()) return;
    const { stage } = command;
    run(value);
    if (command.stage !== stage) taps.changed();
  };
  const cells = directionCells(menu, tapped(direction => command.direction(direction)), signal);
  const weapons = weaponList(panel, tapped, signal);
  menu.append(weapons.list);
  hud.append(menu);
  // 늘 보이는 멈춤 단추는 전투 화면 틀(hud.js)에 있다.
  const halt = document.getElementById('battle-pause'), button = document.querySelector('[data-touch=command]');
  const painter = commandPainter({ hud, page, cells, weapons, halt, button, armory, records, pause, left: () => command.close() });
  const command = makeCommand(painter.paint, weapons.move);
  addChoices(command, { field, navigation, setTargetMode: panel.setTargetMode, targetMode: panel.targetMode, restore, pause, paused: () => menu.hasAttribute('data-paused'), archive });

  // 멈춘 채 언어를 바꾸면 그 자리에서 다시 적는다.
  addEventListener('lq:language', () => { if (command.stage) painter.again(); }, { signal });
  function hold() {
    command.close();
    menu.setAttribute('data-paused', '');
    command.open(); command.direction('down');
    pause(true);
    sound.focus({ preventScroll: true });
  }
  halt.addEventListener('click', () => {
    if (menu.hasAttribute('data-paused')) command.close();
    else hold();
  }, { signal });

  // 새 문건 알림은 H 키처럼 전투를 이어 가며 기록을 연다. 누른 뒤 초점이 남으면 다음 스페이스가 주포 대신 이 단추를 누른다.
  const notice = document.getElementById('battle-unread');
  notice?.addEventListener('click', event => {
    if (event.detail) notice.blur();
    archive();
  }, { signal });

  const keys = commandKeys({ command, hud, sound, archive, hold, dragging: () => finger.dragging, signal });
  // 멈춤 화면 위에 뜬 결산 판을 누르는 것은 바깥을 누른 것이 아니다.
  addEventListener('pointerdown', event => {
    if (document.getElementById('battle-debrief')?.hasAttribute('data-modal')) return;
    if (command.stage && !hud.hasAttribute('data-archive') && !document.body.hasAttribute('data-armory') && !menu.contains(event.target) && !button.contains(event.target) && !halt.contains(event.target) && !event.target.closest?.('#map-sound')) command.close();
  }, { capture: true, signal });
  function reset() {
    if (signal.aborted) return;
    const id = finger.letGo();
    keys.letGo();
    command.close();
    finger.release(id);
  }
  // 다른 앱이나 음악 액자로 초점이 옮겨 가도 멈춘 전투는 멈춘 채 둔다.
  addEventListener('blur', () => { if (menu.hasAttribute('data-paused')) keys.letGo(); else reset(); }, { signal });
  const finger = commandFinger({ command, button, busy: () => keys.holding, signal });
  activeCommand = command;
  reset.dispose = () => {
    if (signal.aborted) return;
    try { reset(); }
    finally {
      controller.abort();
      menu.remove();
      if (activeCommand === command) activeCommand = makeCommand();
    }
  };
  return reset;
}
