// Renders every sound of the game to samples in Chrome and checks its length and loudness.
// `node verification/check-sound.mjs [folder]` also writes each sound as a WAV file and the waveforms as one PNG.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { chromium } from 'playwright-core';

const out = process.argv[2];
const localChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const module = source => 'data:text/javascript;base64,' + Buffer.from(source).toString('base64');
const cues = module(ts.transpileModule(readFileSync('src/shared/ui/sound-synth.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText);
const places = module(readFileSync('game-map/src/sound/ambience-synth.js', 'utf8'));

// Longest sound and loudest peak allowed, in seconds and dBFS. The map's sounds are judged by their average level.
const limits = { tap: [0.06, -20], shutter: [0.15, -8], cue: [1.5, -6], place: [-50, -34, -18] };

const browser = await chromium.launch({ executablePath: process.env.LOCATIONQUEST_CHROME ?? (existsSync(localChrome) ? localChrome : undefined), headless: true });
try {
  const page = await browser.newPage();
  const rendered = await page.evaluate(async ([cues, places]) => {
    const { cues: names, play } = await import(cues), { ambience, times } = await import(places), rate = 48000;
    function measure(name, data, image) {
      const quiet = 10 ** (-60 / 20);
      let peak = 0, first = -1, last = 0, clipped = 0, sum = 0, dc = 0;
      data.forEach((value, i) => {
        const size = Math.abs(value);
        peak = Math.max(peak, size); dc += value;
        if (size >= 1) clipped++;
        if (size > quiet) { if (first < 0) first = i; last = i; }
      });
      for (let i = Math.max(first, 0); i <= last; i++) sum += data[i] ** 2;
      const db = value => Math.round(20 * Math.log10(value) * 10) / 10;
      const pcm = new Int16Array(data.length);
      data.forEach((value, i) => { pcm[i] = Math.max(-1, Math.min(1, value)) * 32767; });
      let binary = '';
      new Uint8Array(pcm.buffer).forEach(byte => { binary += String.fromCharCode(byte); });
      // Loudness by pitch over time, 0 to 8 kHz, for the map's sounds.
      const bands = [];
      if (image === 'place') for (let at = 0; at + 2048 <= data.length; at += 2048) {
        const re = Float64Array.from(data.subarray(at, at + 2048), (value, i) => value * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / 2047))), im = new Float64Array(2048);
        for (let i = 1, j = 0; i < 2048; i++) {
          let bit = 1024;
          for (; j & bit; bit >>= 1) j ^= bit;
          j ^= bit;
          if (i < j) [re[i], re[j]] = [re[j], re[i]];
        }
        for (let size = 2; size <= 2048; size *= 2) for (let i = 0; i < 2048; i += size) for (let k = 0; k < size / 2; k++) {
          const angle = -2 * Math.PI * k / size, wr = Math.cos(angle), wi = Math.sin(angle), a = i + k, b = a + size / 2;
          const tr = re[b] * wr - im[b] * wi, ti = re[b] * wi + im[b] * wr;
          re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        }
        bands.push(Array.from({ length: 341 }, (_, k) => 20 * Math.log10(Math.hypot(re[k], im[k]) + 1e-9)));
      }
      const columns = 900, step = data.length / columns, shape = [];
      for (let x = 0; x < columns; x++) {
        let low = 0, high = 0;
        for (let i = Math.floor(x * step); i < Math.floor((x + 1) * step); i++) { low = Math.min(low, data[i]); high = Math.max(high, data[i]); }
        shape.push([low, high]);
      }
      return { name, image, seconds: Math.round((last - Math.max(first, 0)) / rate * 1000) / 1000, onset: Math.round(Math.max(first, 0) / rate * 1000) / 1000,
        peak: db(peak), rms: db(Math.sqrt(sum / Math.max(1, last - first + 1))), clipped, dc: Math.round(dc / data.length * 1e5) / 1e5, pcm: btoa(binary), shape, bands, length: data.length / rate };
    }
    const results = [];
    for (const name of names) {
      const context = new OfflineAudioContext(1, rate * 1.6, rate);
      play(context, name, 0);
      results.push(measure(name, (await context.startRendering()).getChannelData(0), 'cue'));
    }
    for (const time of times) for (const region of ['gyeongan', 'songjeong', 'namhansanseong']) {
      const seconds = 12, context = new OfflineAudioContext(2, rate * seconds, rate);
      const scene = ambience(context, context.destination, { time, region, seed: 7, fade: 0.5 });
      scene.schedule(seconds);
      const buffer = await context.startRendering(), left = buffer.getChannelData(0), right = buffer.getChannelData(1), mixed = new Float32Array(left.length);
      left.forEach((value, i) => { mixed[i] = (value + right[i]) / 2; });
      // The first second fades in and is left out of the level.
      results.push({ ...measure(time + ' ' + region, mixed.subarray(rate), 'place'), length: seconds - 1 });
    }
    return results;
  }, [cues, places]);

  for (const { name, image, seconds, onset, peak, rms, clipped, dc } of rendered) console.log([name.padEnd(26), image, 'length', seconds + 's', 'onset', onset + 's', 'peak', peak, 'dBFS', 'RMS', rms, 'dBFS', 'clipped', clipped, 'DC', dc].join(' '));
  if (out) {
    mkdirSync(out, { recursive: true });
    for (const { name, pcm } of rendered) {
      const data = Buffer.from(pcm, 'base64'), head = Buffer.alloc(44);
      head.write('RIFF', 0); head.writeUInt32LE(36 + data.length, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
      head.writeUInt32LE(48000, 24); head.writeUInt32LE(96000, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write('data', 36); head.writeUInt32LE(data.length, 40);
      writeFileSync(join(out, name.replace(' ', '-') + '.wav'), Buffer.concat([head, data]));
    }
    const picture = await page.evaluate(rows => {
      const row = 90, canvas = document.createElement('canvas'), context = canvas.getContext('2d');
      canvas.width = 1100; canvas.height = row * rows.length;
      context.fillStyle = '#172c31'; context.fillRect(0, 0, canvas.width, canvas.height);
      rows.forEach(({ name, shape, length, peak, rms, seconds }, index) => {
        const top = index * row, middle = top + row / 2, scale = row / 2 - 6;
        context.strokeStyle = '#2e4a50';
        for (const db of [-6, -12, -24]) for (const sign of [1, -1]) {
          context.beginPath(); context.moveTo(190, middle - sign * scale * 10 ** (db / 20)); context.lineTo(1090, middle - sign * scale * 10 ** (db / 20)); context.stroke();
        }
        for (let t = 0; t < length; t += length > 2 ? 1 : 0.1) { context.beginPath(); context.moveTo(190 + t / length * 900, top + 4); context.lineTo(190 + t / length * 900, top + row - 4); context.stroke(); }
        // The map's sounds are drawn ten times larger (20 dB) to be seen at all.
        const zoom = length > 2 ? 10 : 1;
        context.fillStyle = '#fac84d';
        shape.forEach(([low, high], x) => context.fillRect(190 + x, middle - high * scale * zoom, 1, Math.max(1, (high - low) * scale * zoom)));
        context.fillStyle = '#f6f9f6'; context.font = '600 14px sans-serif';
        context.fillText(name, 8, top + 24);
        context.font = '12px sans-serif';
        context.fillText(`${seconds}s · peak ${peak} · RMS ${rms}`, 8, top + 46);
        context.fillText(length > 2 ? 'grid 1s · drawn ×10' : 'grid 0.1s', 8, top + 66);
        context.fillStyle = '#748176'; context.fillRect(0, top + row - 1, canvas.width, 1);
      });
      return canvas.toDataURL('image/png');
    }, rendered.map(({ name, shape, length, peak, rms, seconds }) => ({ name, shape, length, peak, rms, seconds })));
    writeFileSync(join(out, 'waves.png'), Buffer.from(picture.split(',')[1], 'base64'));
    const spectra = await page.evaluate(rows => {
      const row = 110, canvas = document.createElement('canvas'), context = canvas.getContext('2d');
      canvas.width = 190 + rows[0].bands.length * 3; canvas.height = row * rows.length;
      context.fillStyle = '#000'; context.fillRect(0, 0, canvas.width, canvas.height);
      rows.forEach(({ name, bands }, index) => {
        const top = index * row;
        bands.forEach((frame, x) => frame.forEach((db, k) => {
          const light = Math.max(0, Math.min(1, (db + 40) / 60));
          context.fillStyle = `rgb(${250 * light},${200 * light},${77 * light})`;
          context.fillRect(190 + x * 3, top + row - 4 - k * (row - 8) / 341, 3, 1);
        }));
        context.fillStyle = '#f6f9f6'; context.font = '600 14px sans-serif'; context.fillText(name, 8, top + 24);
        context.font = '12px sans-serif'; context.fillText('0–8 kHz, 11 s', 8, top + 46);
        context.fillStyle = '#748176'; context.fillRect(0, top + row - 1, canvas.width, 1);
      });
      return canvas.toDataURL('image/png');
    }, rendered.filter(item => item.image === 'place').map(({ name, bands }) => ({ name, bands })));
    writeFileSync(join(out, 'spectra.png'), Buffer.from(spectra.split(',')[1], 'base64'));
  }
  for (const { name, image, seconds, onset, peak, rms, clipped, dc } of rendered) {
    assert.equal(clipped, 0, name + ' clips');
    assert.ok(Math.abs(dc) < 0.01, name + ' has a DC offset');
    if (image === 'place') {
      const [quietest, loudest, highest] = limits.place;
      assert.ok(rms >= quietest && rms <= loudest && peak <= highest, `${name} level ${rms} dBFS, peak ${peak} dBFS`);
      continue;
    }
    const [longest, highest] = limits[name] ?? limits.cue;
    assert.ok(onset < 0.01, name + ' starts late');
    assert.ok(seconds <= longest && seconds > 0, `${name} lasts ${seconds}s`);
    assert.ok(peak <= highest && peak > -40, `${name} peaks at ${peak} dBFS`);
  }

  console.log(`소리 ${rendered.filter(item => item.image === 'cue').length}개와 지도 배경 소리 ${rendered.filter(item => item.image === 'place').length}개를 샘플로 만들어 길이와 음량을 확인했습니다.`);
} finally {
  await browser.close();
}
