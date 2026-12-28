// 정본: design/BATTLE-CANON.md 치트 검증판
// 게임보다 먼저 돈다. 앱에 말할 길을 열고, 소리는 셈만 하고 내보내지 않으며, 계산이 제 속도로 도는지 잰다.
// 조건은 앱이 window.lqRun 에 넣고, 말은 앱의 주소 /__app 으로 보낸다(ios/host/validation.rs).
// scene: pair(두 판 비교, 기본) | stress(치트 빌드의 극단시험) | parts(치트 빌드의 기여도 분해) | open(열기만)
// 홈 화면에서 눌러 켜면 조건이 하나도 없다. 그때는 재지 않고 소리와 FPS 표시를 켠 채 첫 화면만 연다.
(() => {
  const run = window.lqRun ?? {}, tapped = !Object.keys(run).length, number = (name, plain) => Number(run[name] ?? plain), scene = run.scene ?? (tapped ? 'open' : 'pair');
  const send = window.fetch.bind(window), app = (name, body) => send('/__app/' + name, { method: 'POST', body });
  // 보내지 못한 말은 버린다. 거절을 그대로 두면 아래의 unhandledrejection 이 다시 말을 보내 끝나지 않는다.
  const tell = (kind, value) => { app('tell', JSON.stringify([kind, typeof value === 'string' ? value : JSON.stringify(value) ?? ''])).catch(() => {}); };
  for (const kind of ['log', 'warn', 'error']) { const plain = console[kind]; console[kind] = (...all) => { tell(kind, all.map(each => each?.stack ?? String(each)).join(' ').slice(0, 1500)); plain.apply(console, all); }; }
  addEventListener('error', event => tell('error', String(event.error?.stack ?? event.message).slice(0, 1500)));
  addEventListener('unhandledrejection', event => tell('error', String(event.reason?.stack ?? event.reason).slice(0, 1500)));
  if (scene === 'stress') {
    window.lqStress = { seconds: number('seconds', 60), view: run.view ?? '극단', parts: (run.parts ?? '').split(',').filter(Boolean), each: number('each', 25), partView: run.partView ?? '탑뷰', hide: number('hide', 1) > 0, feed: number('feed', 1) > 0 };
    window.lqStressTell = text => tell('report', text);
    window.lqStressHide = seconds => app('hide', String(seconds)).then(answer => { if (!answer.ok) throw new Error('화면을 떼지 못했습니다.'); });
  }
  if (scene === 'parts') {
    // 준 것만 넘긴다. 나머지는 재는 쪽의 기본값(game-map/src/cheat/parts/run.js)을 쓴다.
    const list = name => run[name] === undefined ? undefined : run[name].split(',').filter(Boolean), some = name => run[name] === undefined ? undefined : number(name, 0), flag = name => run[name] === undefined ? undefined : number(name, 0) > 0;
    const wanted = { items: list('items'), view: run.view, dist: some('dist'), pitch: some('pitch'), seed: some('shuffle'), each: some('each'), settle: some('settle'), extra: some('extra'), fell: some('fell'), level: some('level'), escort: flag('escort'), foes: some('foes'), pour: list('pour'), whole: flag('whole'), adding: flag('adding'), mix: flag('mix'), rounds: some('rounds') };
    window.lqParts = Object.fromEntries(Object.entries(wanted).filter(([, value]) => value !== undefined));
    // 첫 바퀴를 떠나는 때를 알린다. 준비가 끝난 뒤부터 Instruments 로 기록하려고 쓴다(ios/scripts/trace.mjs).
    let left = false;
    window.lqPartsTell = text => { tell('report', text); if (!left && text.includes('"now":"모두 켬"')) { left = true; tell('구간', '바퀴'); } };
  }
  // 측정 대본(verification/cheat/pair-scene.js)은 이 글 바로 뒤에 들어온다.
  if (scene === 'pair') addEventListener('DOMContentLoaded', () => window.lqPair.run({ seconds: number('seconds', 60), settle: number('settle', 12), dist: number('dist', 185), pitch: number('pitch', .95), level: number('level', 6), fell: number('fell', 40), drive: number('drive', 0) > 0 }, told => tell('report', JSON.stringify(told)), name => tell('구간', name)));
  if (number('ratio', 0)) Object.defineProperty(window, 'devicePixelRatio', { get: () => number('ratio', 0) });
  if (tapped) window.localStorage?.setItem('lq-battle-fps', '1');
  if (number('mute', tapped ? 0 : 1)) {
    const real = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'destination').get, quiet = new WeakMap();
    Object.defineProperty(BaseAudioContext.prototype, 'destination', { configurable: true, get() { if (this instanceof OfflineAudioContext) return real.call(this); let gain = quiet.get(this); if (!gain) { quiet.set(this, gain = this.createGain()); gain.gain.value = 0; gain.connect(real.call(this)); } return gain; } });
  }
  // 같은 셈을 두 번 하고 뒤의 시간을 적는다. 가속이 꺼지면 수십 배가 된다.
  const sum = () => { let a = 1.1; const from = performance.now(); for (let i = 1; i < 2e7; i++) a = Math.fround(a * 1.0000001 + (i & 7) * .5) % 1e6; return [performance.now() - from, a]; };
  sum(); tell('speed', { loopMs: +sum()[0].toFixed(1), secure: isSecureContext, crypto: Boolean(crypto.subtle), origin: location.origin, agent: navigator.userAgent, screen: [screen.width, screen.height, devicePixelRatio] });
})();
