// 정본: [치트 검증판](../../../../design/BATTLE-CANON.md#치트-검증판)
// 게임의 FPS 표시를 켠 채로만 잰다. 전투를 열면 켜고, 재기 전에 숫자가 고쳐지는지 보고, 도는 동안 꺼지는지 지켜보며 화면의 숫자와 우리가 잰 숫자를 견준다. 고른 값은 저장하지 않는다.
import { chooseMeter, meterChanges } from '../../../../game-mode/src/ui/frame-meter.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:fps');
export const dark = 'FPS 표시가 꺼져 있음', wentDark = '도는 동안 FPS 표시가 꺼져 불합격';
/** 표시는 최근 1초의 평균을 0.5초마다 적는다. 멈췄다 이은 뒤 `calm` 이 지나야 표시와 우리가 같은 장들을 센다(ms). `far` 넘게 벌어지면 크게 다르다고 적는다. */
const pace = 500, calm = 1600, gone = 250, far = .1;
const problems = { '꺼져 있음': dark, '도는 동안 꺼짐': wentDark }, tenth = value => Math.round(value * 10) / 10;

/** 재기 전의 결과에 적어 두는 값. 결과의 맨 위에 둔다. */
export const unread = { 'FPS 표시': '확인 전', fps: null };
/** 구간의 한 줄. `lap` 은 바퀴 번호이거나 그것을 대신할 말, `off` 는 지금 끈 항목의 이름, `name` 은 끈 것 대신 적을 말이다. */
export function spanWords({ lap, view, dist, off = [], name }) {
  const less = off.length > 3 ? `${off.slice(0, 2).join(', ')} 외 ${off.length - 2}개` : off.join(', ');
  return [typeof lap === 'number' ? lap + '바퀴' : lap, [view, dist === undefined ? '' : Math.round(dist) + 'm'].filter(Boolean).join(' '), name, less ? '끔 ' + less : name ? '' : '모두 켬'].filter(Boolean).join(' · ');
}

/** `meter` 는 치트가 장을 재는 창구(meter.js), `rest(초)` 는 벽시계로 기다린다. */
export function openFps({ info, meter, rest, lifetime, page = document }) {
  const box = () => page.getElementById('battle-meter'), on = () => box()?.hidden === false;
  const number = () => Number(/^(\d+) FPS$/.exec(box()?.firstElementChild?.textContent ?? '')?.[1] ?? NaN);
  const line = Object.assign(page.createElement('div'), { id: 'cheat-now', hidden: true });
  page.getElementById('battle-hud').append(line);
  let state = '확인 전', following = false, sum = { screen: 0, ours: 0, pairs: 0 }, frames = 0, last = 0, since = 0, read = 0;

  function turnOn() {
    // 표시는 켤 때의 autoReset 을 외웠다가 끌 때 되돌린다. 우리가 모으는 중에 다시 켜도 처음 값을 외우게 한다.
    if (!on()) info.autoReset = true;
    chooseMeter(true, null);
  }
  /** 표시가 화면 안에 보이는지. */
  function seen() {
    if (!on()) return false;
    const { left, top, width, height } = box().getBoundingClientRect(), x = left + width / 2, y = top + height / 2;
    return width > 0 && height > 0 && x > 0 && y > 0 && x < innerWidth && y < innerHeight && getComputedStyle(box()).visibility === 'visible';
  }
  /** 도는 동안 꺼졌으면 적고 다시 켠다. 결과는 그대로 불합격이다. */
  function check() { if (following && !on()) { state = '도는 동안 꺼짐'; turnOn(); } }
  const listen = () => check();
  meterChanges.addEventListener('change', listen);
  lifetime.defer(() => { meterChanges.removeEventListener('change', listen); line.remove(); });
  turnOn();

  function told() {
    const { screen, ours, pairs } = sum, apart = pairs > 0 && Math.abs(screen - ours) > ours * far;
    return { 'FPS 표시': state, fps: { screen: pairs ? tenth(screen / pairs) : null, ours: pairs ? tenth(ours / pairs) : null, pairs, apart }, ...problems[state] && { problem: problems[state] } };
  }
  return {
    /** 재기 전에 부른다. 껐다 켜서 숫자를 비우고 새 숫자가 적히는지 본다. 안 적히면 한 번 더 켜 보고, 그래도 없으면 오류를 낸다. */
    async ready() {
      following = false; state = '꺼져 있음'; sum = { screen: 0, ours: 0, pairs: 0 };
      for (let tries = 0; tries < 2; tries++) {
        chooseMeter(false, null); turnOn();
        for (let i = 0; i < 40; i++) {
          if (seen() && number() >= 0) { state = '켬'; following = true; last = since = read = performance.now(); frames = 0; return; }
          await rest(.1);
        }
      }
      throw new Error(dark);
    },
    /** 전투 걸음마다 부른다. 가려지거나 멈춘 동안에는 걸음이 오지 않아 견주지 않는다. */
    look() {
      if (!following) return;
      const now = performance.now(), size = meter.frames;
      if (!meter.running || size < frames || now - last > gone) since = now;
      frames = size; last = now;
      if (now - since < calm || now - read < pace) return;
      read = now;
      const screen = number(), { gaps } = meter.taken;
      let spent = 0, n = 0;
      while (n < size && spent < 1000) spent += gaps[size - ++n];
      if (!(screen >= 0) || spent < 1000) return;
      sum.screen += screen; sum.ours += n * 1000 / spent; sum.pairs++;
    },
    /** 지금 재는 구간을 표시 위에 한 줄로 적는다. 구간이 바뀔 때만 부른다. */
    label(now) {
      const next = now ? spanWords(now) : '';
      if (line.textContent !== next) line.textContent = next;
      line.hidden = !next;
    },
    told,
    /** 지켜보기를 끝내고 결과의 맨 위에 적을 값을 준다. */
    done() { check(); following = false; line.hidden = true; return told(); },
  };
}
