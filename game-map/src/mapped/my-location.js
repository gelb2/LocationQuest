// 정본: [서비스 화면](../../../design/UI-CANON.md#서비스-화면)
const text = {
  missing: '이 브라우저에서는 위치를 볼 수 없습니다.',
  looking: '내 위치를 찾는 중입니다.',
  outside: '지금 위치는 이 지도 밖입니다.',
  denied: '위치 권한이 꺼져 있습니다. 브라우저 설정에서 이 사이트의 위치를 허용하고 다시 누르세요.',
  silent: '위치 신호를 받지 못했습니다. 신호가 잡히면 표시합니다.',
  off: '내 위치 표시를 껐습니다.',
};
/** Every line of the button, and the one the map writes when the position is chosen. */
export const messages = [...Object.values(text), '내 위치를 표시합니다.'];

/** The button that shows where the participant is, and hides it when pressed again.
 * `found(coords, first)` puts the position on the map and answers false when it lies outside; `off()` takes it away. `tell(line, problem)` writes a line. */
export function myLocation({ geolocation, found, off, press, tell }) {
  // One press's watch. An answer that comes after the watch was closed is dropped.
  let watch;
  function close() {
    geolocation.clearWatch(watch.id);
    watch = undefined;
    press(false);
    off();
  }
  function open() {
    const mine = watch = { first: true };
    let told;
    const once = line => { if (told !== line) tell(told = line, true); };
    press(true);
    tell(text.looking);
    mine.id = geolocation.watchPosition(({ coords }) => {
      if (watch !== mine) return;
      if (found(coords, mine.first) === false) once(text.outside);
      else { mine.first = false; told = undefined; }
    }, ({ code }) => {
      if (watch !== mine) return;
      // 1 is the refusal. The others (no signal, no answer in time) leave the watch running, and the last position stays on the map.
      if (code === 1) { close(); tell(text.denied, true); }
      else if (mine.first) once(text.silent);
    }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
  }
  return {
    toggle() {
      if (!geolocation) tell(text.missing, true);
      else if (watch) { close(); tell(text.off); }
      else open();
    },
  };
}
