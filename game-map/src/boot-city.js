// 정본: [첫 화면의 도시 고르기](../../design/UI-CANON.md#첫-화면의-도시-고르기)
const time = 420, gap = 24, easing = 'cubic-bezier(.2,1.2,.4,1)';

/** 글자마다 따로 움직이게 나눈다. 다 돌면 한 줄로 되돌린다. */
function letters(line) {
  const text = line.textContent;
  line.replaceChildren(...Array.from(text, letter => Object.assign(document.createElement('span'), { textContent: letter })));
  return { all: [...line.children], join() { line.textContent = text; } };
}

const show = (line, on) => { line.toggleAttribute('data-off', !on); line.inert = !on; };

/** 보이던 줄을 위로 밀어내고 다음 줄을 아래에서 올린다. 돌려주는 함수는 남은 움직임을 바로 끝낸다. */
function roll(reel, from, to) {
  const far = reel.clientHeight, out = letters(from), into = letters(to), moves = [];
  const move = (all, start, end) => all.forEach((letter, index) => moves.push(letter.animate(
    [{ transform: `translateY(${start}px)` }, { transform: `translateY(${end}px)` }], { duration: time, delay: index * gap, easing, fill: 'both' })));
  show(to, true);
  from.inert = true;
  reel.dataset.turning = '';
  move(out.all, 0, -far);
  move(into.all, far, 0);
  let turning = true;
  const settle = () => {
    if (!turning) return;
    turning = false;
    for (const each of moves) each.cancel();
    out.join();
    into.join();
    show(from, false);
    delete reel.dataset.turning;
  };
  Promise.all(moves.map(each => each.finished)).then(settle, () => {});
  return settle;
}

/** 두 시작 단추 밑의 단추에는 고른 도시가 보인다. 둘러보기와 투입이 모두 그 도시를 연다. 누르면 이름이 슬롯머신의 숫자처럼 아래에서 위로 넘어간다. 고른 도시는 단추의 `data-city` 에 있고, 이름이 도는 동안에도 누른 순간의 새 도시다. `first` 는 처음에 고를 도시다. */
export function turnCity(choices, still, first) {
  const button = choices?.querySelector('.boot-turn');
  if (!button) return;
  const reel = button.querySelector('.boot-reel'), lines = [...reel.children];
  const pick = line => { button.dataset.city = line.dataset.name; };
  const aimed = lines.find(line => line.dataset.name === first);
  if (aimed) {
    for (const line of lines) show(line, line === aimed);
    pick(aimed);
  }
  let settle;
  button.addEventListener('click', () => {
    settle?.();
    settle = undefined;
    const from = lines.find(line => !line.hasAttribute('data-off')), to = lines[(lines.indexOf(from) + 1) % lines.length];
    pick(to);
    if (still) { show(from, false); show(to, true); }
    else settle = roll(reel, from, to);
  });
}
