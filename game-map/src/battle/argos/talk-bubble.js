// 정본: [전차 위 말풍선](../../../../game-mode/README.md#전차-위-말풍선)
import { tankMark } from '../tank-mark.js';

// 스티커가 말풍선 위로 20px 나온다.
const margin = 12, crown = 24, air = 10, tailRoom = 26;

/** 전차 위에 앉히되 화면 밖과 왼쪽 로그·무전·작은 지도를 피한다. tail 은 말풍선 왼쪽 끝에서 꼬리까지다. */
export function seatBubble(out, x, y, width, height, screenWidth, screenHeight, blocks) {
  let top = Math.min(y - height, screenHeight - height - margin), left = margin, right = screenWidth - margin;
  top = Math.max(crown, top);
  const { ticker, log, feeds } = blocks;
  if (ticker.bottom && x + width / 2 > ticker.left && x - width / 2 < ticker.right) top = Math.max(top, ticker.bottom + crown);
  if (top < log.bottom) left = Math.max(left, log.right + air);
  if (top < feeds.bottom) right = Math.min(right, feeds.left - air);
  // 양옆이 좁으면 로그와 지도 아래로 내려간다.
  if (right - left < width) { top = Math.max(top, Math.max(log.bottom, feeds.bottom) + air); left = margin; right = screenWidth - margin; }
  out.left = Math.round(Math.max(left, Math.min(right - width, x - width / 2)));
  out.top = Math.round(top);
  out.tail = Math.round(Math.max(tailRoom, Math.min(width - tailRoom, x - out.left)));
  return out;
}

function project(out, { matrixWorldInverse: { elements: v }, projectionMatrix: { elements: p } }, x, y, z) {
  const ex = v[0] * x + v[4] * y + v[8] * z + v[12], ey = v[1] * x + v[5] * y + v[9] * z + v[13], ez = v[2] * x + v[6] * y + v[10] * z + v[14];
  const w = p[3] * ex + p[7] * ey + p[11] * ez + p[15];
  out.ahead = w > 0;
  out.x = (p[0] * ex + p[4] * ey + p[8] * ez + p[12]) / w;
  out.y = (p[1] * ex + p[5] * ey + p[9] * ez + p[13]) / w;
}

export function talkBubble() {
  const node = (tag, name) => { const element = document.createElement(tag); if (name) element.className = name; return element; };
  const root = node('div'), paper = node('div', 'talk-paper'), title = node('div', 'talk-title'), name = node('span'), pips = node('i');
  const line = node('p'), who = node('b'), said = node('span'), rest = node('span', 'talk-rest'), face = node('canvas');
  root.id = 'argos-talk';
  root.dataset.tongue = '';
  root.hidden = true;
  face.setAttribute('aria-hidden', 'true');
  tankMark(face);
  title.append(name, pips);
  line.append(who, said, rest);
  paper.append(title, line);
  root.append(face, paper);
  document.getElementById('battle-hud').append(root);

  const at = { x: 0, y: 0, ahead: false }, seat = { left: 0, top: 0, tail: 0 };
  const box = () => ({ left: 0, right: 0, top: 0, bottom: 0 });
  const blocks = { ticker: box(), log: box(), feeds: box() };
  const nodes = { ticker: document.getElementById('battle-ticker'), log: document.getElementById('battle-log'), feeds: document.getElementById('battle-feeds') };
  let text = '', width = 0, height = 0, x, y, tail;
  // 글을 바꾼 프레임에 크기를 물으면 화면 배치를 그 자리에서 다시 계산해 24ms까지 멈춘다. 배치가 끝난 뒤 불리는 관찰자에서만 잰다.
  const measured = () => { measure(); place(); };
  const observer = new ResizeObserver(measured);
  for (const element of Object.values(nodes)) observer.observe(element);
  observer.observe(paper);
  addEventListener('resize', measured);
  function measure() {
    for (const key in nodes) {
      const { left, right, top, bottom } = nodes[key].getBoundingClientRect(), block = blocks[key];
      block.left = left; block.right = right; block.top = top; block.bottom = bottom > top ? bottom : 0;
    }
    width = root.offsetWidth; height = root.offsetHeight;
  }
  function place() {
    if (root.hidden) return;
    const { ahead } = at;
    seatBubble(seat, ahead ? (at.x + 1) * innerWidth / 2 : innerWidth / 2, ahead ? (1 - at.y) * innerHeight / 2 : innerHeight / 2,
      width, height, innerWidth, innerHeight, blocks);
    if (seat.left !== x || seat.top !== y) root.style.transform = `translate(${x = seat.left}px, ${y = seat.top}px)`;
    if (seat.tail !== tail) root.style.setProperty('--talk-tail', `${tail = seat.tail}px`);
  }
  return {
    open(heading, { who: speaker, tone, text: words }, index, total) {
      text = words;
      name.textContent = heading;
      if (pips.childElementCount !== total) pips.replaceChildren(...Array.from({ length: total }, () => node('u')));
      for (let i = 0; i < total; i++) pips.children[i].toggleAttribute('data-read', i <= index);
      who.textContent = speaker; said.textContent = ''; rest.textContent = words;
      root.dataset.who = tone;
      root.hidden = false;
      root.dataset.beat = index % 2;
    },
    text(chars) { said.textContent = text.slice(0, chars); rest.textContent = text.slice(chars); },
    close() { root.hidden = true; },
    /** 카메라가 정해진 뒤 전차 꼭대기의 화면 자리로 옮긴다. */
    follow(camera, tank) {
      if (root.hidden) return;
      project(at, camera, tank.x, tank.y + 11.5, tank.z);
      place();
    },
    dispose() { observer.disconnect(); removeEventListener('resize', measured); },
  };
}
