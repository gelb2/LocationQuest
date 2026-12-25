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
function roll(reel) {
  const [from, to] = [...reel.children].sort((a, b) => a.hasAttribute('data-off') - b.hasAttribute('data-off'));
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

/** `서울 탐색` 밑의 단추를 누르면 도시 이름이 슬롯머신의 숫자처럼 아래에서 위로 넘어간다. */
export function turnCity(choices, still) {
  const button = choices?.querySelector('.boot-turn');
  if (!button) return;
  const reels = choices.querySelectorAll('.boot-reel');
  let settles = [];
  button.addEventListener('click', () => {
    for (const settle of settles) settle();
    settles = [];
    for (const reel of reels) {
      if (still) for (const line of reel.children) show(line, line.hasAttribute('data-off'));
      else settles.push(roll(reel));
    }
  });
}
