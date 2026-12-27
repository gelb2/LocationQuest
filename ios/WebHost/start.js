// 정본: design/BATTLE-CANON.md 치트 검증판
// 게임보다 먼저 돈다. 앱에 말할 길을 열고, 소리는 셈만 하고 내보내지 않으며, 계산이 제 속도로 도는지 잰다.
// 조건은 앱이 window.lqRun 에 넣는다. scene: pair(두 판 비교, 기본) | stress(치트 빌드의 극단시험) | parts(치트 빌드의 기여도 분해) | open(열기만)
(() => {
  const run = window.lqRun ?? {}, number = (name, plain) => Number(run[name] ?? plain), scene = run.scene ?? 'pair';
  const tell = (kind, value) => webkit.messageHandlers.tell.postMessage([kind, typeof value === 'string' ? value : JSON.stringify(value)]);
  for (const kind of ['log', 'warn', 'error']) { const plain = console[kind]; console[kind] = (...all) => { tell(kind, all.map(each => each?.stack ?? String(each)).join(' ').slice(0, 1500)); plain.apply(console, all); }; }
  addEventListener('error', event => tell('error', String(event.error?.stack ?? event.message).slice(0, 1500)));
  addEventListener('unhandledrejection', event => tell('error', String(event.reason?.stack ?? event.reason).slice(0, 1500)));
  if (scene === 'stress') {
    window.lqStress = { seconds: number('seconds', 60), view: run.view ?? '극단', parts: (run.parts ?? '').split(',').filter(Boolean), each: number('each', 25), partView: run.partView ?? '탑뷰', hide: number('hide', 1) > 0, feed: number('feed', 1) > 0 };
    window.lqStressTell = text => tell('report', text);
    window.lqStressHide = seconds => webkit.messageHandlers.hide.postMessage(seconds);
  }
  if (scene === 'parts') {
    // 준 것만 넘긴다. 나머지는 재는 쪽의 기본값(game-map/src/cheat/parts/run.js)을 쓴다.
    const list = name => run[name] === undefined ? undefined : run[name].split(',').filter(Boolean), some = name => run[name] === undefined ? undefined : number(name, 0), flag = name => run[name] === undefined ? undefined : number(name, 0) > 0;
    const wanted = { items: list('items'), view: run.view, dist: some('dist'), pitch: some('pitch'), seed: some('shuffle'), each: some('each'), settle: some('settle'), extra: some('extra'), fell: some('fell'), level: some('level'), escort: flag('escort'), foes: some('foes'), pour: list('pour'), whole: flag('whole'), adding: flag('adding') };
    window.lqParts = Object.fromEntries(Object.entries(wanted).filter(([, value]) => value !== undefined));
    window.lqPartsTell = text => tell('report', text);
  }
  // 측정 대본(verification/cheat/pair-scene.js)은 이 글 바로 뒤에 들어온다.
  if (scene === 'pair') addEventListener('DOMContentLoaded', () => window.lqPair.run({ seconds: number('seconds', 60), settle: number('settle', 12), dist: number('dist', 185), pitch: number('pitch', .95), level: number('level', 6), fell: number('fell', 40), drive: number('drive', 0) > 0 }, told => tell('report', JSON.stringify(told)), name => tell('구간', name)));
  if (number('ratio', 0)) Object.defineProperty(window, 'devicePixelRatio', { get: () => number('ratio', 0) });
  if (number('mute', 1)) {
    const real = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'destination').get, quiet = new WeakMap();
    Object.defineProperty(BaseAudioContext.prototype, 'destination', { configurable: true, get() { if (this instanceof OfflineAudioContext) return real.call(this); let gain = quiet.get(this); if (!gain) { quiet.set(this, gain = this.createGain()); gain.gain.value = 0; gain.connect(real.call(this)); } return gain; } });
  }
  // 같은 셈을 두 번 하고 뒤의 시간을 적는다. 가속이 꺼지면 수십 배가 된다.
  const sum = () => { let a = 1.1; const from = performance.now(); for (let i = 1; i < 2e7; i++) a = Math.fround(a * 1.0000001 + (i & 7) * .5) % 1e6; return [performance.now() - from, a]; };
  sum(); tell('speed', { loopMs: +sum()[0].toFixed(1), secure: isSecureContext, crypto: Boolean(crypto.subtle), origin: location.origin, agent: navigator.userAgent, screen: [screen.width, screen.height, devicePixelRatio] });
})();
