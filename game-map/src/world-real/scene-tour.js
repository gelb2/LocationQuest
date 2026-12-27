// 정본: [서비스 화면](../../../design/UI-CANON.md#서비스-화면)
/** 한 구도를 훑는 시간(초)과, 구도 사이의 막을 덮거나 걷는 시간(ms). 막의 시간은 boot.css의 `.scene-curtain`과 같다. */
export const sceneSeconds = 40, fadeMs = 1400;
/** 막이 다 덮인 것을 확인하는 여유(ms), 새 구도를 막 뒤에서 그리는 시간(ms)과 장수, 이보다 늦은 장은 세지 않는 간격(ms).
 * 그림자 지도는 한 장에 네 칸 가운데 하나씩 새로 그린다. */
const behind = { spare: 80, settle: 250, frames: 6, late: 250 };

/** 구도 사이를 가리는 막. 지도 캔버스 위, 메뉴 아래에 하나만 두고 CSS로 불투명도만 바꾼다. */
export function sceneCurtain(stage, lifetime) {
  const cloth = document.createElement('div');
  cloth.className = 'scene-curtain';
  cloth.setAttribute('aria-hidden', 'true');
  stage.append(cloth);
  lifetime.defer(() => cloth.remove());
  return {
    drop() { delete cloth.dataset.quick; cloth.dataset.down = ''; },
    /** `quick` 은 메뉴를 눌러 지도로 바로 들어갈 때다. */
    lift(quick = false) { if (quick) cloth.dataset.quick = ''; delete cloth.dataset.down; },
  };
}

/** 구도 `count` 개를 차례로 보인다. 한 구도를 다 훑으면 막을 덮고, 다 덮인 뒤에 다음 구도로 옮기고, 그림자까지 새로 그린 뒤에 막을 걷는다.
 * `whole(차례)` 는 그 구도에 드는 조각이 다 서 있는지다. 다 서지 않은 구도는 건너뛴다. `turned()` 는 구도가 바뀐 때다.
 * 그리지 않은 동안의 시간은 세지 않아, 가렸다가 다시 보이면 멈춘 자리에서 잇는다. 장마다 객체를 만들지 않는다. */
export function sceneTour({ curtain, count, whole, turned }) {
  let which = 0, began = 0, last = 0, covering = false, coveredAt = 0, moved = false, drawn = 0;
  function following() {
    for (let i = 1; i < count; i++) {
      const next = (which + i) % count;
      if (whole(next)) return next;
    }
    return which;
  }
  const over = now => now - began >= sceneSeconds * 1000 - fadeMs - behind.spare || !whole(which) && following() !== which;
  function change(now) {
    which = following();
    began = now;
    drawn = 0;
    moved = true;
    turned?.();
  }
  return {
    get which() { return which; },
    /** 처음 구도부터 보인다. 다 서지 않았으면 다음 구도다. */
    start(now) {
      which = 0;
      if (!whole(which)) which = following();
      began = last = now;
      covering = moved = false;
      curtain.lift(true);
    },
    /** 한 장 나아간다. 지금 구도(`which`)를 훑은 시간(초)을 돌려준다. */
    step(now) {
      const gap = now - last;
      last = now;
      if (gap > behind.late) { began += gap; coveredAt += gap; }
      if (moved) {
        if (++drawn > behind.frames && now - began >= behind.settle) { covering = moved = false; curtain.lift(); }
      } else if (covering) {
        if (now - coveredAt >= fadeMs + behind.spare) change(now);
      } else if (over(now)) {
        covering = true;
        coveredAt = now;
        curtain.drop();
      }
      return Math.min(sceneSeconds, (now - began) / 1000);
    },
  };
}
