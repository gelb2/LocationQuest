// 정본: [서울 관광코스 화면](../../../../design/UI-CANON.md#서울-관광코스-화면)

/**
 * 코스를 보여도 되는 화면인지 살피고, 주소에 적힌 코스를 연다.
 * `address()` 는 지금 주소의 값, `allowed()` 는 서울 3D 탐색 화면인지, `show(켬)` 은 단추를 보이는 일, `forget()` 은 주소에서 코스를 지우는 일이다.
 */
export function makeVisit({ session, address, allowed, show, forget }) {
  let shown = false, unread = true;
  function look() {
    const on = allowed();
    if (on !== shown) show(shown = on);
    if (!on) return session.drop();
    if (!unread) return;
    unread = false;
    const asked = address(), id = asked.get('course');
    if (id && !session.open(id, Number(asked.get('stop') ?? 1) - 1)) forget();
  }
  return {
    look,
    /** 뒤로·앞으로 가기로 주소가 바뀌었다. 옮겨 온 주소는 고치지 않고 보던 코스만 접는다. 새 주소의 코스는 화면이 준비되면 연다. */
    moved() { session.end(true); unread = true; },
    /** 모드를 바꾸는 동안에는 단추를 켤 수 없다. 끝난 때를 알리는 신호가 없어 때마다 다시 본다. */
    tick() { if (!shown || unread) look(); else session.follow(); },
  };
}
