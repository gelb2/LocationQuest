import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { options } from '../check-web-instruments.mjs';
import { destination, driver, inputSequence, production, steer } from './route.mjs';
import { assess, assessMusic, assessPictures, musicStep } from './assess.mjs';
import { processes, gpuTimes, footprints, sampleFootprints } from './system.mjs';
import { distribution, errorType, graphicsCounter, graphicsError, isMusicFrame, pixelChange } from './observe.mjs';
import { instrumentPage } from './preload.mjs';
import { eventsOf, musicRetries, summarize, timing } from './summary.mjs';
import { mergeGc } from './gc.mjs';
import tracks from '../../game-mode/src/ui/music-tracks.json' with { type: 'json' };

test('a separate media clock is limited to the selected public player', () => {
  const id = tracks.find(t => t.title.startsWith('Machinery Force')).videoId;
  assert.equal(isMusicFrame('https://www.youtube.com/embed/' + id + '?controls=0'), true);
  assert.equal(isMusicFrame('https://www.youtube.com/embed/different'), false);
  assert.equal(isMusicFrame('https://www.youtube.com.example.org/embed/' + id), false);
  assert.equal(isMusicFrame('about:blank'), false);
  assert.equal(errorType({name:'Error',message:"Permission policy 'Fullscreen' check failed"}), 'fullscreen-policy');
});

test('a lost browser retains evidence, a partial log never proves completion', () => {
  const rows = [{ ms: 50, kind: 'start' }, { ms: 1050, kind: 'sample', gaps: [250] },
    { ms: 2050, kind: 'sample', gaps: [12, 18] }, { ms: 3000, kind: 'watch' },
    { ms: 8000, kind: 'freeze', reason: 'no-heartbeat' }];
  const recovered = eventsOf(rows.map(x => JSON.stringify(x)).join('\n') + '\n{"ms":90');
  const result = summarize(recovered);
  assert.equal(result.finish, undefined);
  assert.equal(result.freezes, 1);
  assert.equal(result.frameGaps.max, 18);
  assert.equal(result.duration, 7.95);
});

test('manual and home are separate, no speed overrides, accounts or arbitrary remote origins', () => {
  const opts = options(['--out=run']);
  assert.equal(opts.seconds, 1200);
  assert.equal(opts.engine, 'webkit');
  const url = new URL(destination(production, 'manual'));
  assert.equal(url.pathname, '/game-map/index.html');
  assert.equal(url.searchParams.get('clock'), '16:27');
  assert.equal(url.searchParams.has('rate'), false);
  assert.equal(new URL(destination(production, 'home')).pathname, '/');
  assert.equal(new URL(destination(production, 'argos')).searchParams.get('operation'), '1');
  assert.throws(() => options(['--origin=https://example.org','--out=run']));
  assert.throws(() => options(['--origin=http://localhost:8080/path','--out=run']));
  assert.throws(() => options(['--gc','--out=run']));
});

test('replay accepts only ordered movement keys recorded after start', () => {
  const start = {kind:'start', ms:600};
  const moving = {kind:'keys', ms:700, keys:['KeyA','KeyW']};
  const finish = {kind:'finish', ms:4000};
  assert.deepEqual(inputSequence([start,moving,finish], 3000), [{at:100,keys:['KeyA','KeyW']}]);
  assert.throws(() => inputSequence([start,{...moving, keys:['Enter']},finish], 3000));
  assert.throws(() => inputSequence([start,moving,{...moving, ms:650},finish], 3000));
  assert.throws(() => inputSequence([start,moving], 3000));
});

function heartbeat(ms, seconds, overrides = {}) {
  return { kind:'sample', ms, t:ms, clock:ms / 1000, rendererFrame:ms, manual:true, hidden:false,
    rate:1, gaps:[17], renderer:{}, resources:{glBuffer:{}},
    music:{playing:true, machinery:true, iframe:true, generation:1, seek:0,
      player:{state:1, muted:false, seconds, measuredAt:ms}, ...overrides} };
}

test('a replay clip can end before the observation without adding later keys', () => {
  const args = ['--out=x','--seconds=122','--replay=recorded'];
  assert.equal(options(args).replaySeconds,122);
  const config = options([...args,'--replay-seconds=120']);
  assert.equal(config.replaySeconds,120);
  assert.throws(() => options(['--out=x','--replay-seconds=120']));
  for (const value of ['0','-2','120.1','123']) assert.throws(() => options([...args,'--replay-seconds='+value]));
  const events = [{kind:'start',ms:1000},{kind:'keys',ms:120999,keys:['KeyW']},
    {kind:'keys',ms:121000,keys:['KeyD']},{kind:'finish',ms:123000}];
  assert.deepEqual(inputSequence(events,config.replaySeconds*1000),[{at:119999,keys:['KeyW']}]);
});

test('replay distinguishes the input request, acknowledgement, grace time and missed keys', async () => {
  async function run(now, durationMs) {
    const records = [];
    const keyboard = { down: async () => { now += 5; }, up: async () => {} };
    const control = driver({keyboard}, (kind, row) => records.push({kind,...row}), [{at:119999,keys:['KeyW']}],
      {now:()=>now,clipMs:120000,durationMs});
    await control.move();
    await control.stop();
    const result = control.state();
    const report = assess([{kind:'ready',seconds:durationMs/1000,replay:true},{kind:'start',ms:0},
      heartbeat(1000,1),heartbeat(2000,2),{kind:'finish',ms:Math.max(now,durationMs),...result},{kind:'cleanup',remaining:[]}]);
    return { result, report, event:records.find(e=>e.kind==='replay-input') };
  }
  const grace = await run(119999,122000);
  assert.equal(grace.result.requested.clip,1);
  assert.equal(grace.result.confirmed.grace,1);
  assert.equal(grace.event.requestedMs,119999);
  assert.equal(grace.event.confirmedMs,120004);
  assert.equal(grace.report.exitCode,0);
  assert.equal((await run(120010,122000)).result.requested.grace,1);
  const late = await run(119999,120000);
  assert.equal(late.result.confirmed.after,1);
  assert.deepEqual(late.report.verification.failures,['late-replay']);
  const missing = await run(120000,120000);
  assert.equal(missing.result.sent,0);
  assert.equal(missing.event,undefined);
  assert.deepEqual(missing.report.verification.failures,['incomplete-replay']);
  assert.equal(missing.report.exitCode,1);
});

test('a rejected keyboard command is not counted as sent', async () => {
  const keyboard = {down:async()=>{throw Error('key rejected');}};
  const control = driver({keyboard},()=>{},[{at:119999,keys:['KeyW']}],{now:()=>120000,clipMs:120000,durationMs:122000});
  await assert.rejects(control.move(),/key rejected/u);
  assert.equal(control.state().requested.grace,1);
  assert.equal(control.state().sent,0);
});

test('WebGL diagnostics retain only recognized methods, reasons and explicit bounded fields', () => {
  const head = 'GL_INVALID_OPERATION: glDrawElementsInstanced: Vertex buffer is not big enough for the draw call';
  const expected = {code:'GL_INVALID_OPERATION', method:'drawElementsInstanced', reason:'vertex-buffer-too-small'};
  assert.deepEqual(graphicsError('[driver] ' + head + '.'), expected);
  assert.deepEqual(graphicsError(head + ' (offset=24, required: 4096, available: 64)'),
    {...expected,offset:24,required:4096,available:64});
  assert.deepEqual(graphicsError('WebGL: INVALID_OPERATION: drawArrays: Vertex fetch requires 120, but attribs only supply 8.'),
    {code:'GL_INVALID_OPERATION',method:'drawArrays',reason:'vertex-fetch',required:120,available:8});
  assert.deepEqual(graphicsError(head + ' (offset=55, unknown=9)'), expected);
  assert.deepEqual(graphicsError(head + ' (size=4294967296)'), expected);
  assert.deepEqual(graphicsError(head + ' https://example.invalid/?offset=420&count=4'), expected);
  assert.deepEqual(graphicsError('GL_INVALID_OPERATION: otherMethod: arbitrary message'),
    {code:'GL_INVALID_OPERATION'});
  assert.deepEqual(graphicsError('WebGL: INVALID_UNRECOGNIZED: extra'), {code:'GL_INVALID'});
  assert.deepEqual(graphicsError('WebGL: CONTEXT_LOST_WEBGL'), {code:'CONTEXT_LOST_WEBGL'});
  assert.equal(graphicsError('drawElements: unrelated status'), null);
});

test('Chromium texture errors retain fixed reasons with or without a GL code and exclude raw labels', () => {
  const invalid = 'GL_INVALID_OPERATION: ';
  assert.deepEqual(graphicsError(invalid + 'Invalid mailbox name.'),
    {code:'GL_INVALID_OPERATION',reason:'invalid-mailbox-name'});
  assert.deepEqual(graphicsError(invalid + 'Texture is not a shared image.'),
    {code:'GL_INVALID_OPERATION',reason:'texture-not-shared-image'});
  const mailbox = 'glCreateAndTexStorage2DSharedImageCHROMIUM';
  assert.deepEqual(graphicsError('[driver] ' + invalid + mailbox + ': Invalid mailbox name. [unrelated]'),
    {code:'GL_INVALID_OPERATION',method:mailbox,reason:'invalid-mailbox-name'});
  for (const method of ['glBeginSharedImageAccessDirectCHROMIUM','glEndSharedImageAccessDirectCHROMIUM']) {
    assert.deepEqual(graphicsError(invalid + method + ': Texture is not a shared image.'),
      {code:'GL_INVALID_OPERATION',method,reason:'texture-not-shared-image'});
  }
  const message = 'glCopySubTextureCHROMIUM: Source texture is not a valid texture object.';
  assert.deepEqual(graphicsError('GL_INVALID_VALUE: ' + message),
    {code:'GL_INVALID_VALUE',method:'glCopySubTextureCHROMIUM',reason:'invalid-source-texture'});
  assert.deepEqual(graphicsError(message.replace(':','')),
    {code:'texture-error',method:'glCopySubTextureCHROMIUM',reason:'invalid-source-texture'});
  assert.deepEqual(graphicsError('Invalid mailbox name: private-data'),{code:'texture-error',reason:'invalid-mailbox-name'});
  assert.deepEqual(graphicsError('glUnknownCHROMIUM: Texture is not a shared image. https://example.invalid'),
    {code:'texture-error',reason:'texture-not-shared-image'});
  assert.equal(graphicsError('Texture is a shared image.'),null);
});

test('repeated console messages preserve time ranges and later methods without an unbounded log', () => {
  const events = [];
  let ms = 200;
  const gl = graphicsCounter((kind, row) => events.push({kind,...row}), () => ms++);
  assert.equal(gl.record('regular frame'),false);
  for (let i = 0; i < 100; i++) gl.record('GL_INVALID_OPERATION: glDrawArrays: Vertex buffer is too small.');
  gl.record('WebGL: INVALID_OPERATION: useProgram: No valid program.');
  gl.flush();
  assert.equal(events.length,37);
  assert.equal(events.at(-2).method,'useProgram');
  assert.equal(events.at(-2).ordinal,101);
  assert.equal(events.at(-1).total,101);
  assert.equal(events.at(-1).groups[0].count,100);
  assert.equal(events.at(-1).groups[0].firstMs,200);
  assert.equal(events.at(-1).groups[0].lastMs,299);
});

test('a retry separates the request, click completion and first observed forward interval', () => {
  const attempts = musicRetries([
    {kind:'player-error',ms:3000,lastTime:42}, {kind:'music-retry',retry:1,ms:4000},
    {kind:'music-clicked',retry:1,ms:4100}, heartbeat(5000,42,{playing:false}),
    heartbeat(6000,.2,{generation:2}),heartbeat(7000,1.2,{generation:2}),
    {kind:'player-error',ms:8000,lastTime:3}, {kind:'music-retry',retry:2,ms:9000},
    heartbeat(10000,2,{generation:3}), heartbeat(11000,1,{generation:3}),
    {kind:'player-error',ms:12000,lastTime:1}, heartbeat(13000,2), heartbeat(14000,3)
  ]);
  assert.deepEqual(attempts[0], {retry:1,requestedMs:4000,clickedMs:4100,errorMs:3000,priorSeconds:42,
    resumed:{firstMs:6000,secondMs:7000,generation:2,firstSeconds:.2,secondSeconds:1.2}});
  assert.equal(attempts[1].clickedMs,null);
  assert.equal(attempts[1].resumed,null);
});

test('time progress must be fresh, on the same track and in normal playback', () => {
  const a = heartbeat(10000, 12);
  assert.equal(musicStep(a, heartbeat(11000, 13)), 'advanced');
  assert.equal(musicStep(a, heartbeat(11000, 0)), 'rewind');
  assert.equal(musicStep(a, heartbeat(11000, 12)), 'still');
  assert.equal(musicStep(a, heartbeat(11000, 120)), 'jump');
  assert.equal(musicStep(a, heartbeat(11000, 13, {seek:1})), 'transition');
  assert.equal(musicStep(a, heartbeat(11000, 13, {generation:2})), 'transition');
  assert.equal(musicStep(a, heartbeat(11000, 13, {machinery:false})), 'other-track');
  assert.equal(musicStep(a, heartbeat(11000, 13, {playing:false})), 'stopped');
  assert.equal(musicStep(a, heartbeat(11000, 13, {iframe:false})), 'stopped');
  assert.equal(musicStep(a, heartbeat(11000, 13, {player:undefined})), 'unmeasured');
  assert.equal(musicStep(a, heartbeat(11000, 13, {player:{...a.music.player, seconds:13}})), 'unmeasured');
  assert.equal(musicStep(a, heartbeat(17000, 19)), 'unmeasured');
  assert.equal(assessMusic([a, heartbeat(11000,13), heartbeat(15000,17)]).missingAfterStart, true);
});

test('a static first picture is measurable. A failed picture breaks the comparison chain', () => {
  const still = [0,10000,20000,30000,40000].map(ms => ({kind:'pixels',ms,change:ms ? {fraction:0} : null}));
  const result = assessPictures(still, 0, 41000);
  assert.equal(result.longestStillMs, 40000);
  assert.equal(result.changes, 0);
  still[2] = {kind:'unavailable',name:'pixels',ms:20000};
  const missing = assessPictures(still, 0, 41000);
  assert.equal(missing.misses, 1);
  assert.equal(missing.longestStillMs, 10000);
  assert.ok(assessPictures([], 0, 41000).misses > 0);
});

test('execution duration, coverage, graphics, interruption and track verdicts are independent', () => {
  const good = [{kind:'ready',seconds:12,music:true,route:'manual',full:true}, {kind:'start',ms:0},
    {kind:'pixels',ms:20,change:null}, {kind:'system',ms:50,pids:[{pid:1}]},
    ...Array.from({length:11},(_,i)=> heartbeat((i+1)*1000, i+1)),
    {kind:'pixels',ms:11100,change:{fraction:.3}}, {kind:'finish',ms:12000}, {kind:'cleanup',remaining:[]}];
  assert.equal(assess(good).exitCode, 0);
  for (const kind of ['graphics-error','context','crash','interrupted','player-error','fatal']) {
    const bad = assess([...good,{kind,ms:5000}]);
    assert.equal(bad.exitCode, 1);
    assert.equal(bad.execution.completed, !['crash','interrupted','fatal'].includes(kind));
  }
  const noPicture = assess(good.filter(x => x.kind !== 'pixels'));
  assert.equal(noPicture.verification.status, 'unmeasured');
  assert.equal(noPicture.exitCode, 2);
  const noTrack = assess(good.map(x => x.music ? {...x,music:{...x.music,player:undefined}} : x));
  assert.notEqual(noTrack.exitCode, 0);
  const early = assess(good.map(x => x.kind === 'finish' ? {...x,ms:11999} : x));
  assert.equal(early.execution.completed, false);
  assert.equal(early.exitCode, 1);
});

test('automatic trips require selection, moving samples in automatic mode and HUD evidence', () => {
  const rows = [{kind:'ready',seconds:12,route:'argos',full:true}, {kind:'plan',plan:'short'}, {kind:'start',ms:0},
    {kind:'pixels',ms:20,change:null}, {kind:'system',ms:50,pids:[{pid:1}]},
    ...[1,2,3].map(i=>({...heartbeat(1000*i,i),manual:false,motion:{x:4*i,z:0},
      destination:'순화동',nextStop:'홍대·대흥',remainingKm:4.7})),
    {kind:'pixels',ms:11100,change:{fraction:.3}}, {kind:'finish',ms:12000}, {kind:'cleanup',remaining:[]}];
  assert.equal(assess(rows).exitCode,0);
  assert.deepEqual(assess(rows.filter(e=>e.kind !== 'plan')).verification.unmeasured,['route-selection']);
  assert.deepEqual(assess(rows.map(e=>({...e,motion:{x:0,z:0}}))).verification.unmeasured,['automatic-travel']);
  assert.deepEqual(assess(rows.map(e=>({...e,remainingKm:undefined}))).verification.unmeasured,['route-display']);
  const manual = rows.map(e=>({...e,manual:true}));
  assert.ok(assess(manual).verification.unmeasured.includes('automatic-travel'));
});

test('신길동 자동 주행은 같은 출발점과 게임 배속에서 지도 시계만 바꾼다', () => {
  const args = ['--out=trip', '--route=singil'];
  const fixed = options(args), moving = options([...args, '--timelapse']);
  assert.equal(moving.timelapse, true);
  assert.equal(fixed.timelapse, false);
  assert.throws(() => options([...args, '--plan=short']));
  assert.throws(() => options([...args, '--replay=old']));
  const url = new URL(destination(production, moving.route));
  assert.equal(url.searchParams.get('at'), '37.527772,126.925827');
  assert.equal(url.searchParams.get('clock'), '16:27');
  assert.equal(url.searchParams.has('light'), false);
  assert.equal(url.searchParams.has('rate'), false);
  const sample = (n, overrides) => ({
    ...heartbeat(n * 1000, n), manual:false, motion:{ x: n * 5, z: 0, tile:'-19_5' },
    sunTime:'16:27', sunMoving:'false', sunSpeed:'10분/초',
    destination:'신길동', nextStop:'을지로3가', remainingKm:17.5, ...overrides
  });
  const clear = { checked: 600, unknown: 0, missing: 0 };
  const testTrip = (options, a, b, under = clear, near = clear) => assess([
    { ...options, seconds:12, kind:'ready' }, { kind:'start', ms:0 },
    { kind:'pixels', ms:20, change:null }, { kind:'system', ms:60, pids:[{pid:1}] },
    sample(1,a), sample(2,b), { kind:'pixels', ms:11100, change:{fraction:.3} },
    { kind:'surface', ms:11999, under, near }, { kind:'finish', ms:12000 }, { kind:'cleanup', remaining:[] }
  ]);
  const first = {sunMoving:'true',sunTime:'23:56'}, next = {sunMoving:'true',sunTime:'00:06'};
  assert.equal(testTrip(fixed).exitCode, 0);
  assert.equal(testTrip(moving,first,next).exitCode, 0);
  assert.deepEqual(testTrip(moving,first,first).verification.failures, ['timeline']);
  assert.deepEqual(testTrip(fixed,first,next).verification.failures, ['timeline']);
  assert.deepEqual(testTrip(moving,first,{...next,rate:32}).verification.failures, ['altered-clock']);
  assert.deepEqual(testTrip(moving,first,{...next,sunSpeed:'1시간/초'}).verification.failures, ['timeline']);
  assert.deepEqual(testTrip(fixed,{}, {}, {...clear,missing:3}).verification.failures, ['surface-under']);
  assert.deepEqual(testTrip(fixed,{}, {}, clear, {...clear,missing:1}).verification.failures, ['surface-near']);
  assert.deepEqual(testTrip(fixed,{}, {}, null, {...clear,unknown:4}).verification.unmeasured, ['surface-under','surface-near']);
  assert.ok(testTrip(fixed,{}, {manual:true}).verification.failures.includes('manual-intervention'));
  assert.ok(testTrip(fixed,{motion:{tile:'other'}}).verification.unmeasured.includes('singil-origin'));
});

test('automatic HUD samples keep the current label separate from the prior label and next stop', () => {
  let heartbeat, sample;
  const next = { querySelector: selector => ({
    '.battle-goal':{ textContent:'홍대·대흥' }, '.battle-range':{textContent:'4.7km'}
  })[selector] };
  const label = {textContent:'이전순화동\n홍대·대흥4.7km', querySelector: selector => ({
    '.battle-here':{textContent:'순화동'}, '.battle-next:not([hidden])':next
  })[selector]};
  const context = { location:{origin:production}, performance:{now:()=>1}, Document:class {},
    document:{ hidden:false, querySelector: s=>s === '#battle-destination:not([hidden])' ? label : null,
      addEventListener(){}, querySelectorAll:()=>[] },
    addEventListener(){}, requestAnimationFrame(){}, setInterval: cb=>{ heartbeat=cb; },
    __lqObserve: async row=>{sample=row;} };
  context.top=context.window=context;
  runInNewContext('(' + instrumentPage.toString() + ')({full:true,origin:location.origin})',context);
  heartbeat();
  assert.equal(sample.destination,'순화동');
  assert.equal(sample.nextStop,'홍대·대흥');
  assert.equal(sample.remainingKm,4.7);
});

test('capture windows do not erase a visible stall away from the screenshot', () => {
  const samples = [heartbeat(1100,0),
    {...heartbeat(2300,1), lastFrame:2300, gaps:[400,100,700]}];
  const r = timing(samples,[{ms:1250,cost:80}],0);
  assert.equal(r.nearCapture.max,400);
  assert.equal(r.awayFromCapture.max,700);
  assert.equal(r.slowest[0].captureMs,null);
});

test('CDP GC times exclude other renderers, do not count nested spans twice and require a thread marker', () => {
  const thread = {pid:5, tid:7};
  const spans = [{...thread,ts:10,dur:4000}, {...thread,ts:60,dur:500},
    {...thread,ts:3000,dur:1010}, {...thread,ts:8000,dur:1000},
    {pid:9,tid:7,ts:100,dur:99500}, {pid:5,tid:50,ts:140,dur:117000}];
  assert.deepEqual(mergeGc(spans,thread),{measured:true,count:2,totalMs:5,longestMs:4,pid:5});
  assert.equal(mergeGc(spans).measured, false);
  assert.equal(mergeGc([],thread).measured,false);
});

test('turns follow the shortest signed angle and only normal keys are used', () => {
  assert.deepEqual(steer({x:0,z:0,yaw:0}, [0, 3]), ['KeyW']);
  assert.deepEqual(steer({x:0,z:0,yaw:-Math.PI}, [0, -3]), ['KeyW']);
  assert.deepEqual(steer({x:0,z:0,yaw:0}, [3, 0]), ['KeyA']);
  assert.deepEqual(steer({x:0,z:0,yaw:0}, [-3, 0]), ['KeyD']);
  assert.deepEqual(steer({x:0,z:0,yaw:0}, [-3, 0], 20), ['KeyS', 'KeyA']);
});

test('process matching excludes pre-existing WebKit, unrelated Safari and other Chrome profiles', () => {
  const table = [
    '10 4 1000 0:00.20 /cache/wk/Playwright',
    '11 1 4096 1:00.25 /cache/wk/WebContent.Development',
    '12 1 2048 1:00.25 /cache/wk/GPU.Development',
    '13 1 5000 0:03.21 /System/WebKit/WebContent',
    '14 1 1234 0:01.11 /Applications/Google Chrome'
  ].join('\n');
  const rows = processes(table, 4, new Set([11]), 'webkit', '/cache/wk/');
  assert.deepEqual(rows.map(r => r.pid), [10,12]);
  assert.equal(rows[1].cpuSeconds, 60.25);
  assert.equal(rows[1].rssKiB, 2048);
  const result = gpuTimes('+-o AGXDeviceUserClient "IOUserClientCreator" = "pid 12, x" "accumulatedGPUTime"=3000000000', rows);
  assert.equal(result[0].gpuSeconds, null);
  assert.equal(result[1].gpuSeconds, 3);
});

test('a GPU can cost much more than RSS, an exited helper is not a zero measurement', () => {
  const ps = [{ pid: 111, role: 'gpu', rssKiB: 1000 }, { pid: 112, role: 'web', rssKiB: 300 }];
  const high = 16 * 1024 ** 3;
  const capture = value => footprints(ps, JSON.stringify({ 111: value, 999: 7 }));
  const rows = [capture(100), capture(high), capture(200), footprints(ps, '')];
  assert.deepEqual(rows[1], [{ ...ps[0], footprintBytes: high }, { ...ps[1], footprintBytes: null }]);
  assert.equal(footprints(ps, 'bad data')[0].footprintBytes, null);
  assert.equal(footprints(ps, '{"111":-1}')[0].footprintBytes, null);
  const summary = summarize([{ kind: 'start', ms: 0 },
    ...rows.map((pids, i) => ({ kind: 'system', ms: i + 1, pids }))]);
  assert.equal(summary.processes[0].peak, 1000);
  assert.deepEqual(summary.processes[0].footprintBytes, { initial: 100, peak: high, last: 200, samples: 3 });
  assert.equal(summary.processes[1].footprintBytes, null);
});

test('reads the current process physical footprint on macOS', { skip: process.platform !== 'darwin' }, async () => {
  const [self, gone] = await sampleFootprints([{ pid: process.pid }, { pid: 2147483647 }]);
  assert.ok(self.footprintBytes > 0);
  assert.equal(gone.footprintBytes, null);
});

test('frame p95 is a nearest rank over frames, no samples is not a zero-time success', () => {
  assert.equal(distribution([]).p95, null);
  assert.deepEqual(distribution([...Array(19).fill(15), 2020]), {count:20,p95:15,max:2020,over250:1,over1000:1});
  assert.equal(pixelChange(null, [1]), null);
  assert.equal(pixelChange([1,2], [1,7]).fraction, .5);
  assert.equal(pixelChange([1,2], [1,2]).mean, 0);
});

test('isolated preload preserves GL return values, counts deletes once and resets hidden gaps', () => {
  const reports = [], events = {};
  let frame, heartbeat, t = 0;
  class GL {
    createBuffer() { return { gl: this }; }
    deleteBuffer() { return 42; }
  }
  class Document {}
  const context = {
    location: { origin: production }, document: { hidden: false, querySelector: () => null, querySelectorAll: () => [],
      addEventListener: (k, cb) => { events[k] = cb; } },
    performance: { now: () => t }, Document, WebGLRenderingContext: GL,
    addEventListener: (k, cb) => { events[k] = cb; },
    requestAnimationFrame: cb => { frame = cb; }, setInterval: cb => { heartbeat = cb; },
    __lqObserve: async event => { reports.push(structuredClone(event)); }
  };
  context.top = context.window = context;
  runInNewContext('(' + instrumentPage.toString() + ')({full:true,origin:location.origin})', context);
  const gl = new GL();
  const a = gl.createBuffer();
  assert.equal(a.gl, gl);
  assert.equal(gl.deleteBuffer(a), 42);
  gl.deleteBuffer(a);
  frame(); t = 16; frame();
  context.document.hidden = true;
  events.visibilitychange({});
  t = 9000;
  context.document.hidden = false;
  events.visibilitychange({});
  frame(); t += 20; frame(); heartbeat();
  assert.deepEqual(reports.at(-1).gaps, [16,20]);
  assert.equal(reports.at(-1).resources.glBuffer.created, 1);
  assert.equal(reports.at(-1).resources.glBuffer.released, 1);
});
