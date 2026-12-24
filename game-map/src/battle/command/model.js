// 정본: [명령 메뉴](../../../../design/BATTLE-CANON.md#명령-메뉴)
// 명령 메뉴의 단계: 0 닫힘, 1 네 갈래, 2 고르기, 3 고른 뒤, 4 무기별. 화면은 모른다.
export const directions = ['up', 'right', 'down', 'left'];
export const weaponStage = 4;

export function makeCommand(draw = () => {}, moveWeapon = () => {}) {
  const entries = new Map();
  let stage = 0, entry, pressed = false, gestured = false;
  function close() {
    stage = 0; entry = undefined; pressed = gestured = false;
    draw(stage);
  }
  return {
    add(direction, item) { entries.set(direction, item); },
    get stage() { return stage; },
    open() {
      if (stage) return;
      stage = 1;
      draw(stage, entries, '명령');
    },
    close,
    openAt(direction) { close(); this.open(); this.direction(direction); },
    press() {
      if (stage) close();
      else { this.open(); pressed = true; }
    },
    release() {
      if (pressed && gestured && stage < 3) close();
      pressed = gestured = false;
    },
    direction(direction, repeat = false) {
      if (repeat) return;
      if (pressed) gestured = true;
      if (stage === 1) {
        entry = entries.get(direction);
        if (!entry) return;
        stage = 2;
        draw(stage, entry.choices, entry.label, entry.value());
      } else if (stage === 2) {
        const choice = entry.choices[direction];
        if (!choice || choice.available && !choice.available()) return;
        // 멈춤 화면 안에서 여는 화면(열람 기록)은 메뉴를 그대로 둔다.
        if (choice.stays?.()) { choice.run(); return; }
        stage = choice.list ? weaponStage : 3;
        choice.run?.();
        draw(stage, entry.choices, entry.label, choice.value, direction);
      } else if (stage === weaponStage) {
        moveWeapon(direction);
      }
    },
  };
}
