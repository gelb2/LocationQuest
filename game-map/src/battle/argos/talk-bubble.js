// 정본: [전차 위 말풍선](../../../../design/BATTLE-CANON.md#전차-위-말풍선)
import { bindRest, bindWords } from '../../shared/copy/bind.js';
import { boxOf, screenHeight, screenWidth } from '../../../../game-mode/src/landscape.js';

// lowRoom 은 휴대폰에서 타격 단추 밑에 가장 긴 장을 넓게 펼 높이(px)다.
const margin = 12, air = 10, tailRoom = 30, lowRoom = 100;
// 휴대폰에서 전차 옆에 세울 때 쓰는 값. reach 는 전차 꼭대기의 점에서 왼쪽 끝까지, drop 은 포탑까지의 거리(m)다. lens 는 전투를 여는 카메라에서 화면 높이 1px에 드는 1m의 크기다.
const aside = { reach: 9.4, drop: 7.5, lens: 1 / (2 * Math.tan(22 * Math.PI / 180) * 34), sway: 2.3, least: 150, most: 240, tall: 215, corner: 16 };
// 왼쪽 조작 가운데 말풍선이 덮지 않는 것의 오른쪽 끝. Breach 글자는 타격 단추 묶음 밖으로 나온다.
const leftEdge = ({ breach, gauge }) => Math.max(breach.bottom ? breach.right : 0, gauge?.bottom ? gauge.right : 0, margin - 4) + 4;
// 한 장의 줄과 진행 표시의 자리. 전투 중에는 만들지 않고 이 자리를 다시 쓴다.
export const slots = { rows: 8, pips: 32 };
// 전파 아이콘의 크기(hud.css의 #argos-signal과 같다).
const wave = { width: 66, height: 58 };

const hits = (block, left, top, width, height) => block?.bottom && top < block.bottom && top + height > block.top && left < block.right && left + width > block.left;

// 옮긴 시계는 화면 어디에나 있다. 시계와 조작·글의 변에 붙인 자리 가운데 지금 자리에서 가장 가까운 빈자리를 고른다. 프레임마다 부르므로 배열을 다시 쓴다.
const sides = ['panel', 'fire', 'breach', 'ticker', 'log', 'feeds'], across = new Array(3 + 2 * sides.length), down = new Array(3 + 2 * sides.length), found = { x: 0, y: 0 };
function clearOf(x, y, width, height, screenWidth, screenHeight, blocks) {
  across[0] = x; across[1] = margin; across[2] = screenWidth - margin - width;
  down[0] = y; down[1] = margin; down[2] = screenHeight - margin - height;
  for (let i = 0; i < sides.length; i++) {
    const block = blocks[sides[i]] ?? blocks.panel, k = 3 + 2 * i;
    across[k] = block.left - air - width; across[k + 1] = block.right + air;
    down[k] = block.top - air - height; down[k + 1] = block.bottom + air;
  }
  let least = Infinity;
  for (let i = 0; i < across.length; i++) {
    const px = across[i];
    if (px < margin || px + width > screenWidth - margin) continue;
    for (let j = 0; j < down.length; j++) {
      const py = down[j], far = (px - x) ** 2 + (py - y) ** 2;
      if (far >= least || py < margin || py + height > screenHeight - margin) continue;
      let k = 0;
      while (k < sides.length && !hits(blocks[sides[k]], px, py, width, height)) k++;
      if (k < sides.length) continue;
      least = far; found.x = px; found.y = py;
    }
  }
  return least < Infinity;
}

/** 전차 위에 앉히되 화면 밖과 왼쪽 로그·무전·작은 지도를 피한다. tail 은 말풍선 왼쪽 끝에서 꼬리까지다. */
export function seatBubble(out, x, y, width, height, screenWidth, screenHeight, blocks) {
  let top = Math.min(y - height, screenHeight - height - margin), left = margin, right = screenWidth - margin;
  top = Math.max(margin, top);
  const { ticker, log, feeds, tools } = blocks;
  if (ticker.bottom && x + width / 2 > ticker.left && x - width / 2 < ticker.right) top = Math.max(top, ticker.bottom + air);
  if (top < log.bottom) left = Math.max(left, log.right + air);
  if (top < feeds.bottom) right = Math.min(right, feeds.left - air);
  // 휴대폰의 음악 단추와 접힌 시계는 로그 밑이나 작은 지도 왼쪽에 있다. 그 높이에 걸치면 옆으로 비킨다.
  if (blocks.phone && tools?.bottom && top < tools.bottom && top + height > tools.top) {
    if (tools.left + tools.right < screenWidth) left = Math.max(left, tools.right + air);
    else right = Math.min(right, tools.left - air);
  }
  // 양옆이 좁으면 로그와 지도 아래로 내려간다.
  if (right - left < width) { top = Math.max(top, Math.max(log.bottom, feeds.bottom) + air); left = margin; right = screenWidth - margin; }
  let at = Math.max(left, Math.min(right - width, x - width / 2));
  // 편 음악 플레이어·시계에 가리면 그 위로, 위가 좁으면 그 왼쪽으로 비킨다. 위로 갈 때 왼쪽 로그에 걸리면 로그 오른쪽으로 옮긴다.
  const { panel, breach, fire } = blocks;
  // 발사 단추를 덮지 않게 왼쪽으로, 왼쪽이 좁으면 위로, 그래도 좁으면 왼쪽 로그 아래에서 왼쪽으로 비킨다.
  if (hits(fire, at, top, width, height)) {
    const beside = fire.left - air - width, above = fire.top - air - height;
    const roof = Math.max(margin, ticker.bottom && at + width > ticker.left && at < ticker.right ? ticker.bottom + air : 0, at < log.right + air ? log.bottom : 0);
    if (beside >= left) at = beside;
    else if (above >= roof) top = above;
    else if (beside >= margin) { at = beside; top = Math.max(top, log.bottom + air); }
  }
  // 타격 단추 옆으로 비킨다. 단추가 화면 왼쪽에 있으면 오른쪽으로, 오른쪽에 있으면 왼쪽으로 간다.
  if (hits(breach, at, top, width, height)) {
    const beside = breach.left + breach.right < screenWidth ? breach.right + air : breach.left - air - width;
    if (beside >= left && beside + width <= right) at = beside;
    // 옆자리가 작은 지도에 막히면 지도 아래로 내려가 옆에 앉고, 그래도 좁으면 단추 아래로 간다.
    else if (beside >= margin && beside + width <= screenWidth - margin) { at = beside; top = Math.max(top, feeds.bottom + air); }
    else top = breach.bottom + air;
    // 두 단추 사이가 말풍선보다 좁으면 타격 단추 바로 아래, 발사 단추 왼쪽에 앉는다. 아래의 목적지 글은 덮지 않는다.
    if (hits(fire, at, top, width, height) && fire.left - air - width >= margin) { at = fire.left - air - width; top = breach.bottom + air; }
  }
  // 영상 칸은 어느 것도 덮을 수 없어 옮긴 시계처럼 사방의 빈자리를 찾는다.
  if (panel?.moved || panel?.video) { if (hits(panel, at, top, width, height) && clearOf(at, top, width, height, screenWidth, screenHeight, blocks)) { at = found.x; top = found.y; } }
  else if (hits(panel, at, top, width, height)) {
    const above = panel.top - height - air, beside = panel.left - air - width, rightSide = panel.right + air;
    const under = ticker.bottom && at + width > ticker.left && at < ticker.right ? ticker.bottom + air : margin;
    const aside = above < log.bottom ? Math.max(at, log.right + air) : at;
    if (above >= under && (above >= feeds.bottom || aside + width <= feeds.left) && !hits(fire, aside, above, width, height)) { top = above; at = aside; }
    else if (beside >= (top < log.bottom ? log.right + air : margin)) at = beside;
    else if (rightSide + width <= (top < feeds.bottom ? feeds.left - air : screenWidth - margin) && !hits(fire, rightSide, top, width, height)) at = rightSide;
  }
  // 폭을 줄여도 무전에 걸리는 장은 타격 단추 아래, 발사 단추 왼쪽에 앉는다.
  if (blocks.low && !panel?.video) { top = breach.bottom + 4; at = Math.max(breach.left, Math.min(x - width / 2, fire.left - air - width)); }
  out.left = Math.round(at);
  // 무전이 길어도 화면 아래로 나가지 않는다.
  out.top = Math.round(Math.max(margin, Math.min(top, screenHeight - height - (blocks.low ? 4 : margin))));
  out.tail = Math.round(Math.max(tailRoom, Math.min(width - tailRoom, x - out.left)));
  return out;
}

/** 앉은 장이 단추나 무전에 걸리면 이 말풍선에 새로 줄 폭(px). 0 이면 그대로 둔다. 바뀐 폭으로 다시 앉힌 뒤 또 부른다.
 * `blocks.narrow` 는 타격 단추와 발사 단추 사이의 폭으로 줄인 것이고, `blocks.low` 는 타격 단추 바로 아래에 넓게 편 것이다. */
export function reseat({ left, top }, width, height, blocks) {
  const { ticker, fire, breach, panel, narrow } = blocks, slot = fire.bottom && breach.bottom && breach.right < fire.left;
  if (blocks.low || !height) return 0;
  if (narrow) blocks.low = Boolean(breach.bottom && hits(ticker, left, top, width, height));
  else if (hits(fire, left, top, width, height)) blocks.narrow = true;
  else if (slot) {
    const over = hits(breach, left, top, width, height), under = top >= breach.bottom && left < breach.right;
    // 태블릿의 타격 단추 아래에는 목적지와 새 문건 글이 있다. 휴대폰은 편 플레이어가 말풍선을 타격 단추로 밀어 올리거나 덮는다.
    if (!blocks.phone) blocks.narrow = over || under;
    else if (panel?.bottom && !panel.video && panel.top - breach.bottom >= lowRoom) blocks.low = over || under && hits(panel, left, top, width, height);
  }
  if (blocks.low) return Math.floor(fire.left - air - breach.left);
  return blocks.narrow && !narrow ? Math.max(200, Math.floor(fire.left - (slot ? breach.right : 0) - 2 * air)) : 0;
}

// 옆자리의 오른쪽 끝은 로그의 끝이다. 시계를 이 자리로 옮겨 폈으면 시계 앞에서 멈춘다.
const rightEdge = ({ log, panel }, edge) => Math.min(log.right + air, panel?.moved && panel.bottom && panel.left - air - edge >= 120 ? panel.left - air : Infinity);
/** 휴대폰에서 전차 옆에 세울 폭. 타격 단추와 로그 폭 사이이고, 전차가 화면에서 가장 왼쪽에 올 때의 남는 폭이다. 티커 높이는 쓰지 않는다. 편 판이 옆자리를 낮게 막고 있으면 0 이다. */
export function asideWidth(screenWidth, screenHeight, blocks) {
  const { log, panel } = blocks, edge = leftEdge(blocks), room = rightEdge(blocks, edge) - edge;
  if (panel?.bottom && !panel.moved && panel.left < log.right && panel.top - air - log.bottom < aside.tall) return 0;
  const free = screenWidth / 2 - (aside.reach + aside.sway) * aside.lens * screenHeight - edge;
  return room < 120 ? 0 : Math.floor(Math.min(room, aside.most, Math.max(aside.least, free)));
}

/** 휴대폰에서 전차 왼쪽에 세운다. (x, y)는 전차 꼭대기, scale 은 그 자리의 1m 크기(px)다. 앉을 자리가 없으면 false 다. */
export function seatAside(out, x, y, scale, width, height, screenWidth, screenHeight, blocks) {
  const { log, stick, tools } = blocks, edge = leftEdge(blocks), right = rightEdge(blocks, edge);
  if (right - edge < width) return false;
  const left = Math.max(edge, Math.min(right, x - aside.reach * scale) - width), turret = y + aside.drop * scale;
  // 왼쪽 로그 아래에 선다. 음악과 시계 단추가 떠 있으면 그 아래에 서고, 조종 원판도 비킬 수 있으면 비킨다.
  const under = tools?.bottom && left < tools.right && left + width > tools.left ? tools.bottom : 0, roof = Math.max(margin, log.bottom + 4, under + 4);
  let floor = screenHeight - margin;
  if (stick?.bottom && left < stick.right && stick.top - 4 - roof >= height) floor = stick.top - 4;
  let top = Math.max(roof, Math.min(turret - height / 2, floor - height));
  if (top + height > screenHeight - 4) top = screenHeight - 4 - height;
  if (top < log.bottom) return false;
  out.left = left; out.top = top;
  for (const key of sides) if (hits(blocks[key], left, top, width, height)) {
    if (!clearOf(left, top, width, height, screenWidth, screenHeight, blocks) || hits(stick, found.x, found.y, width, height)) return false;
    out.left = found.x; out.top = found.y;
    break;
  }
  out.left = Math.round(out.left); out.top = Math.round(out.top);
  out.side = out.left + width / 2 < x ? 'left' : 'right';
  out.tail = Math.round(Math.max(aside.corner, Math.min(height - aside.corner, turret - out.top)));
  return true;
}

/** 말풍선이 떠 있는 동안 비켜 둘 티커의 자리. 티커가 닫히거나 짧아져도 올라가지 않고, 떠 있지 않을 때도 두 줄 자리를 비운다.
 * 낮은 휴대폰 화면(갤럭시 297px)에서는 말풍선이 티커 바로 밑에 앉아서, 티커를 따라가면 한 말풍선이 스무 번 넘게 뛴다(2026-12-24). */
export function holdTicker(held, live, twoLines, fresh) {
  if (live.bottom) { held.left = live.left; held.right = live.right; held.top = live.top; }
  const kept = fresh ? 0 : held.bottom;
  held.bottom = held.right > held.left ? Math.max(kept, live.bottom, held.top + twoLines) : 0;
  return held;
}

function project(out, { matrixWorldInverse: { elements: v }, projectionMatrix: { elements: p } }, x, y, z) {
  const ex = v[0] * x + v[4] * y + v[8] * z + v[12], ey = v[1] * x + v[5] * y + v[9] * z + v[13], ez = v[2] * x + v[6] * y + v[10] * z + v[14];
  const w = p[3] * ex + p[7] * ey + p[11] * ez + p[15];
  out.ahead = w > 0;
  out.scale = p[5] / w;
  out.x = (p[0] * ex + p[4] * ey + p[8] * ez + p[12]) / w;
  out.y = (p[1] * ex + p[5] * ey + p[9] * ez + p[13]) / w;
}

export function talkBubble() {
  const node = (tag, name) => { const element = document.createElement(tag); if (name) element.className = name; return element; };
  const words = element => { const text = document.createTextNode(''); element.append(text); return text; };
  const root = node('div'), title = node('div', 'talk-title'), name = node('span'), pips = node('i'), heading = words(name);
  root.id = 'argos-talk';
  root.dataset.tongue = '';
  root.hidden = true;
  const marks = Array.from({ length: slots.pips }, () => node('u'));
  pips.append(...marks);
  title.append(name, pips);
  root.append(title);
  const rows = Array.from({ length: slots.rows }, () => {
    const line = node('p', 'talk-row'), who = node('b'), said = node('span', 'talk-said'), rest = node('span', 'talk-rest');
    line.append(who, said, rest);
    line.hidden = true;
    root.append(line);
    return { line, who: words(who), said: words(said), rest: words(rest), text: '', start: 0, shown: 0 };
  });
  const wifi = node('div'), waves = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  wifi.id = 'argos-signal';
  wifi.hidden = true;
  wifi.setAttribute('aria-hidden', 'true');
  waves.setAttribute('viewBox', '0 0 48 40');
  for (const d of ['M24 33.5v.01', 'M16.6 25.4a10.6 10.6 0 0 1 14.8 0', 'M10.2 18.6a19.8 19.8 0 0 1 27.6 0', 'M3.8 11.8a29 29 0 0 1 40.4 0']) {
    const wave = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    wave.setAttribute('d', d);
    waves.append(wave);
  }
  wifi.append(waves);
  document.getElementById('battle-hud').append(root, wifi);
  // 전투 화면 안의 속성을 하나 고칠 때마다 WebKit은 `:has()` 규칙을 다시 맞춘다. 말풍선을 열며 90번을 고치면 11~14ms가 걸려서 달라진 것만 고친다.
  const flags = new Map();
  function flag(element, name, on) {
    let own = flags.get(element);
    if (!own) flags.set(element, own = {});
    if (own[name] === on) return;
    own[name] = on;
    element.toggleAttribute(name, on);
  }
  function age(row, value) {
    if (row.age === value) return;
    row.age = value;
    if (value) row.line.dataset.age = value; else row.line.removeAttribute('data-age');
  }
  function put(words, text) { if (words.data !== text) words.data = text; }
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let count = 0, blink = false, fresh = true, twoLines = 0;

  const at = { x: 0, y: 0, ahead: false, scale: 0 }, seat = { left: 0, top: 0, tail: 0, side: '' };
  // 전차 옆에 세우는 폭. 0 이면 전차 위에 앉힌다. 열 때 정하고 닫힐 때까지 바꾸지 않는다. blocked 는 연 뒤에 옆자리가 막혔다는 표지다.
  let beside = 0, blocked = false, side = '';
  const box = () => ({ left: 0, right: 0, top: 0, bottom: 0 });
  const blocks = { ticker: box(), log: box(), feeds: box(), breach: box(), fire: box(), panel: box(), stick: box(), gauge: box(), tools: box(), phone: false, narrow: false, low: false };
  const pad = document.querySelectorAll('#fire-pad button');
  const nodes = { ticker: document.getElementById('battle-ticker'), log: document.getElementById('battle-log'), feeds: document.getElementById('battle-feeds'), breach: document.getElementById('battle-breach'), stick: document.getElementById('stick-base') };
  const live = box(), own = box(), keys = box(), hiddenKeys = box();
  // 음악과 시계 단추는 손을 떼면 숨는다. 말풍선이 떠 있는 동안 한 번이라도 보였으면 닫힐 때까지 그 아래에 둔다.
  let keysSeen = false;
  let width = 0, height = 0, wide = 0, tall = 0, x, y, tail, signalX, signalY;
  // 글을 바꾼 프레임에 크기를 물으면 화면 배치를 그 자리에서 다시 계산해 24ms까지 멈춘다. 배치가 끝난 뒤 불리는 관찰자에서만 잰다.
  const measured = () => { measure(); place(); };
  const observer = new ResizeObserver(measured);
  // 뒤늦게 찾은 요소는 다음 장부터 지켜본다. 관찰자 안에서 바로 지켜보면 첫 보고를 그 장에 넘기지 못해 브라우저가 오류 알림을 낸다.
  const found = [];
  for (const element of Object.values(nodes)) if (element) observer.observe(element);
  for (const button of pad) observer.observe(button);
  observer.observe(root);
  addEventListener('resize', measured);
  // 옮긴 시계는 크기가 그대로라 관찰자가 부르지 않는다.
  addEventListener('lq:clock', measured);
  addEventListener('lq:video-moved', measured);
  function measure() {
    // Breach 글자는 말풍선보다 늦게 붙을 수 있어 잴 때 찾는다.
    if (!nodes.gauge && (nodes.gauge = document.querySelector('.breach-gauge'))) found.push(nodes.gauge);
    const sized = wide !== screenWidth() || tall !== screenHeight();
    if (sized) { blocks.ticker.left = blocks.ticker.right = blocks.ticker.bottom = 0; fresh = true; }
    for (const key in nodes) {
      if (!nodes[key]) continue;
      const { left, right, top, bottom } = boxOf(nodes[key]), block = key === 'ticker' ? live : blocks[key];
      block.left = left; block.right = right; block.top = top; block.bottom = bottom > top ? bottom : 0;
    }
    if (live.bottom && (sized || !twoLines)) twoLines = tickerRoom(nodes.ticker);
    holdTicker(blocks.ticker, live, twoLines, fresh || root.hidden && wifi.hidden);
    fresh = false;
    const { fire } = blocks;
    fire.bottom = 0;
    for (const button of pad) {
      const { left, right, top, bottom } = boxOf(button);
      if (bottom <= top) continue;
      const first = !fire.bottom;
      fire.left = first ? left : Math.min(fire.left, left); fire.right = first ? right : Math.max(fire.right, right);
      fire.top = first ? top : Math.min(fire.top, top); fire.bottom = Math.max(fire.bottom, bottom);
    }
    measurePanel();
    width = root.offsetWidth; height = root.offsetHeight;
    wide = screenWidth(); tall = screenHeight();
  }
  /** 채널 이름과 본문 두 줄의 높이. 화면 크기가 바뀔 때만 잰다. */
  function tickerRoom(ticker) {
    const name = boxOf(ticker.firstElementChild), words = boxOf(ticker.lastElementChild);
    return words.top - name.top + 2 * parseFloat(getComputedStyle(ticker.lastElementChild).lineHeight);
  }
  // 플레이어와 시계는 전투보다 늦게 붙을 수 있어 잴 때마다 찾는다. 휴대전화 전투에서는 둘 가운데 하나만 편다.
  let player, bar, key;
  function measureKeys() {
    key ??= document.querySelector('.stage > .music-key');
    keys.bottom = 0;
    for (const each of [key, bar?.hasAttribute('data-open') || bar?.hasAttribute('data-moved') ? null : bar]) {
      if (!each || each.hidden) continue;
      const { left, right, top, bottom } = boxOf(each);
      if (bottom <= top) continue;
      const first = !keys.bottom;
      keys.left = first ? left : Math.min(keys.left, left); keys.right = first ? right : Math.max(keys.right, right);
      keys.top = first ? top : Math.min(keys.top, top); keys.bottom = Math.max(keys.bottom, bottom);
    }
  }
  function measurePanel() {
    if (!player && (player = document.querySelector('.music-player'))) found.push(player);
    if (!bar && (bar = document.querySelector('#timeline'))) found.push(bar);
    const { device } = document.body.dataset;
    blocks.phone = device === 'phone';
    // 영상 칸은 태블릿과 데스크톱에서도 비킨다.
    const video = Boolean(player && !player.hidden && player.dataset.video !== undefined && player.dataset.covered === undefined);
    // 영상 칸이나 편 시계 때문에 감춘 무전은 자리를 차지하지 않는다.
    if ((video || document.body.hasAttribute('data-clock-open')) && nodes.ticker.checkVisibility?.({ visibilityProperty: true }) === false) blocks.ticker.bottom = 0;
    let open = video ? player
      : device !== 'desktop' && (player && !player.hidden ? player : device === 'phone' && bar?.hasAttribute('data-open') ? bar : null);
    // 옮긴 시계를 편 동안에는 태블릿과 데스크톱에서도 비킨다.
    const moved = !open && Boolean(bar?.hasAttribute('data-moved') && (bar.hasAttribute('data-open') || device === 'desktop'));
    if (moved) open = bar;
    const { left, right, top, bottom } = open ? boxOf(open) : { left: 0, right: 0, top: 0, bottom: 0 };
    measureKeys();
    Object.assign(blocks.panel, { left, right, top, bottom, video, moved: moved || open === bar && Boolean(bar?.hasAttribute('data-moved')) });
  }
  function place() {
    if (root.hidden && wifi.hidden) return;
    if (!keysSeen && !document.body.hasAttribute('data-battle-idle')) keysSeen = true;
    blocks.tools = keysSeen ? keys : hiddenKeys;
    const { ahead } = at, over = ahead ? (at.x + 1) * wide / 2 : wide / 2, above = ahead ? (1 - at.y) * tall / 2 : tall / 2;
    const scale = ahead ? at.scale * tall / 2 : 0;
    if (!wifi.hidden) {
      if (!beside || !seatAside(seat, over, above, scale, wave.width, wave.height, wide, tall, blocks)) seatBubble(seat, over, above, wave.width, wave.height, wide, tall, blocks);
      if (seat.left !== signalX || seat.top !== signalY) wifi.style.transform = `translate(${signalX = seat.left}px, ${signalY = seat.top}px)`;
      return;
    }
    // 옆자리가 막히면 follow 가 폭을 되돌릴 때까지 제자리에 둔다. 관찰자 안에서 크기를 바꾸면 관찰이 되풀이된다.
    if (beside) { if (!seatAside(seat, over, above, scale, width, height, wide, tall, blocks)) { blocked = true; return; } }
    else { seat.side = ''; seatBubble(seat, over, above, width, height, wide, tall, blocks); }
    if (seat.side !== side) { side = seat.side; root.dataset.aside = side; }
    if (seat.left !== x || seat.top !== y) root.style.transform = `translate(${x = seat.left}px, ${y = seat.top}px)`;
    if (seat.tail !== tail) root.style.setProperty('--talk-tail', `${tail = seat.tail}px`);
    own.left = x; own.right = x + width; own.top = y; own.bottom = y + height;
  }
  /** 새 말풍선이나 전파 아이콘이 뜰 때 한 번 정한다. 유튜브 영상 칸이 열려 있으면 칸을 비켜 앉는 규칙을 쓴다. */
  function choose() {
    beside = blocks.phone && !blocks.panel.video ? asideWidth(wide, tall, blocks) : 0;
    blocked = blocks.narrow = blocks.low = keysSeen = false;
    side = seat.side = beside ? 'left' : '';
    if (side) root.dataset.aside = side; else root.removeAttribute('data-aside');
    root.style.maxWidth = beside ? `${beside}px` : '';
  }
  return {
    still: () => calm.matches,
    open(label, { who: speaker, text, cursor, large, speakers }, index, total) {
      flag(root, 'data-large', Boolean(large));
      flag(title, 'hidden', Boolean(speakers));
      // 깜박이는 마지막 밑줄은 글에서 떼어 CSS 가 찍는다.
      const lines = (cursor ? text.replace(/_$/, '') : text).split('\n');
      blink = Boolean(cursor);
      // 한 말풍선의 다음 장에서는 줄인 폭을 그대로 쓴다. 장마다 폭이 바뀌면 자리도 함께 뛴다.
      if (root.hidden && wifi.hidden) choose();
      count = Math.min(lines.length, rows.length);
      put(heading, bindWords(label));
      flag(pips, 'hidden', !total);
      for (let i = 0; i < marks.length; i++) {
        flag(marks[i], 'hidden', i >= total);
        flag(marks[i], 'data-read', i <= index);
      }
      let start = 0;
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        flag(row.line, 'hidden', i >= count);
        age(row, 0);
        flag(row.line, 'data-cursor', false);
        row.text = i < count ? lines[i] : '';
        row.start = start;
        row.shown = 0;
        start += row.text.length + 1;
        put(row.who, speakers ? speakers[i] ?? '' : i ? '' : speaker);
        put(row.said, '');
        put(row.rest, bindWords(row.text));
      }
      root.hidden = false;
    },
    /** `chars` 자까지 보이고 `current` 줄을 읽는 중이다. 지난 줄은 나이만큼 흐려지고, `writing` 이면 그 줄에 커서가 깜박인다. */
    text(chars, current, writing) {
      for (let i = 0; i < count; i++) {
        const row = rows[i], shown = Math.max(0, Math.min(row.text.length, chars - row.start));
        if (shown !== row.shown) {
          row.shown = shown;
          const said = row.text.slice(0, shown);
          row.said.data = bindWords(said);
          row.rest.data = bindRest(said, row.text.slice(shown));
        }
        age(row, i < current ? Math.min(2, current - i) : 0);
        flag(row.line, 'data-cursor', Boolean(i === current && (writing || (blink && i === count - 1))));
      }
    },
    close() { root.hidden = true; },
    /** 떠 있는 말풍선의 화면 자리. 표적 글자가 비킨다. */
    box: () => root.hidden ? null : own,
    /** 전파 칸을 `level` 칸까지 채운다. 음수면 아이콘을 거둔다. */
    signal(level) {
      if (level >= 0 && root.hidden && wifi.hidden) choose();
      wifi.hidden = level < 0;
      if (level < 0) return;
      root.hidden = true;
      for (let i = 0; i < 4; i++) waves.children[i].toggleAttribute('data-on', i < level);
    },
    /** 카메라가 정해진 뒤 전차 꼭대기의 화면 자리로 옮긴다. */
    follow(camera, tank) {
      while (found.length) observer.observe(found.pop());
      if (root.hidden && wifi.hidden) return;
      project(at, camera, tank.x, tank.y + 11.5, tank.z);
      place();
      if (root.hidden || blocks.low) return;
      // 연 뒤에 옆자리가 막히거나 화면 크기가 바뀌면 이 말풍선만 전차 위로 올린다. 크기는 관찰자 밖인 여기서 바꾼다. 관찰자 안에서 바꾸면 관찰이 되풀이된다.
      if (blocked) { beside = 0; blocked = false; side = seat.side = ''; root.removeAttribute('data-aside'); root.style.maxWidth = ''; return; }
      if (beside) return;
      const most = reseat(seat, width, height, blocks);
      if (most) root.style.maxWidth = `${most}px`;
    },
    dispose() { observer.disconnect(); removeEventListener('resize', measured); removeEventListener('lq:clock', measured); removeEventListener('lq:video-moved', measured); },
  };
}
