// 정본: [화면 배치](../../../../design/UI-CANON.md#화면-배치)
/** 내 위치 단추. `move(좌표)` 는 지도 안이면 참을 돌려주고, 처음 잡은 자리는 `found`, 그 뒤로 옮긴 자리는 `moved` 가 받는다. `tell` 은 할 말을 장소 판에 띄운다. */
export function locateButton(button, { status, tell, move, found, moved }) {
  let watch;
  button.addEventListener('click', () => {
    if (!navigator.geolocation) { tell('이 브라우저에서는 위치를 볼 수 없습니다.'); return; }
    status.textContent = '내 위치를 찾는 중입니다.';
    if (watch !== undefined) navigator.geolocation.clearWatch(watch);
    let first = true;
    watch = navigator.geolocation.watchPosition(({ coords }) => {
      if (!move(coords)) { tell('지금 위치는 이 지도 밖입니다.'); return; }
      if (first) found(); else moved();
      first = false;
      button.setAttribute('aria-pressed', 'true');
    }, () => { button.setAttribute('aria-pressed', 'false'); tell('위치 권한을 허용하면 내 위치가 표시됩니다.'); },
    { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
  });
}
