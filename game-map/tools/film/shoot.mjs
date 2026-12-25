// 장면을 하나씩 그린다. 장면마다 새 프로세스가 캡처 자리를 잡고, 다 그리면 놓는다.
// node game-map/tools/film/shoot.mjs --build <빌드 폴더> --out <출력 폴더> [--still 장,장] [--samples 16] [--shots /__scout/파일.js] 장면…
/* global __battle, __rig */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { webkit } from 'playwright-core';
import { takeSlot } from '../capture-slot.mjs';
import { openServer } from './server.mjs';
import { quiet } from './quiet.mjs';

const { values, positionals } = parseArgs({ allowPositionals: true, options: { build: { type: 'string' }, out: { type: 'string' }, still: { type: 'string' }, samples: { type: 'string', default: '16' }, shots: { type: 'string', default: '/__film/shots.js' }, one: { type: 'boolean' } } });
const W = 1920, H = 1080, build = resolve(values.build), out = resolve(values.out);
mkdirSync(out, { recursive: true });

async function draw(id) {
  await quiet();
  await takeSlot(console.log, { handleSignals: false });
  let encoder, received = 0;
  const server = await openServer(build, async (n, pixels) => {
    if (pixels.length !== W * H * 4) throw new Error('그림 크기가 다르다: ' + pixels.length);
    received++;
    if (values.still) {
      const jpeg = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-i', '-', '-vf', 'vflip', '-q:v', '2', `${out}/${id}-${String(n).padStart(3, '0')}.jpg`], { stdio: ['pipe', 'inherit', 'inherit'] });
      jpeg.stdin.end(pixels);
      await once(jpeg, 'exit');
      return;
    }
    encoder ??= spawn('nice', ['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', '24', '-i', '-', '-vf', 'vflip,scale=out_color_matrix=bt709:out_range=tv', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '6', '-pix_fmt', 'yuv444p',
      '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', `${out}/${id}.mkv`], { stdio: ['pipe', 'inherit', 'inherit'] });
    if (!encoder.stdin.write(pixels)) await once(encoder.stdin, 'drain');
  });
  const browser = await webkit.launch(), stop = async () => { await browser.close(); server.close(); process.exit(143); };
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, stop);
  try {
    const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, locale: 'ko-KR', serviceWorkers: 'block' }), page = await context.newPage();
    page.on('pageerror', error => console.log('오류', error.message.slice(0, 300)));
    page.on('console', message => { if (message.type() === 'error' && !/404|Failed to load/.test(message.text())) console.log('화면', message.text().slice(0, 400)); });
    for (const name of ['mute.js', 'gate.js']) await page.addInitScript({ path: fileURLToPath(new URL(name, import.meta.url)) });
    await page.goto(server.origin + '/robots.txt');
    const { at, clock, date } = await page.evaluate(async ([path, name]) => { const { shots } = await import(path), { at, clock, date } = shots.find(shot => shot.id === name); return { at, clock, date }; }, [values.shots, id]);
    const query = new URLSearchParams({ city: 'seoul', view: '3d', region: 'yongsan', battle: '1', clock, at: at.join(','), seed: '1', measure: '1' });
    if (date) query.set('date', date);
    await page.goto(`${server.origin}/?${query}&debug`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__battle?.field.clock > .5 && __battle.field.navigation, undefined, { timeout: 90000, polling: 200 });
    const opened = await page.evaluate(async ([path, name, width, height]) => {
      window.__rig = await import('/__film/rig.js');
      const { shots } = await import(path);
      return __rig.open(shots.find(shot => shot.id === name), { width, height });
    }, [values.shots, id, W, H]);
    console.log(id, JSON.stringify(opened));
    const result = await page.evaluate(options => __rig.run(options), { samples: Number(values.samples), only: values.still === 'all' || !values.still ? undefined : values.still.split(',').map(Number) });
    if (encoder) { encoder.stdin.end(); await once(encoder, 'exit'); }
    writeFileSync(`${out}/${id}.json`, JSON.stringify({ opened, received, ...result }));
    console.log(id, received + '장', result.ms + 'ms', '사건', result.events.length, result.errors.length ? '오류 ' + result.errors[0] : '');
  } finally { await browser.close(); server.close(); }
}

if (positionals.length === 1) await draw(positionals[0]);
else for (const id of positionals) {
  const child = spawn(process.execPath, [fileURLToPath(import.meta.url), ...Object.entries(values).map(([name, value]) => `--${name}=${value}`), id], { stdio: 'inherit' });
  let halted = false;
  const halt = () => { halted = true; child.kill('SIGTERM'); };
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, halt);
  const [code] = await once(child, 'exit');
  for (const signal of ['SIGINT', 'SIGTERM']) process.off(signal, halt);
  if (code) process.exitCode = code;
  if (halted) break;
}
