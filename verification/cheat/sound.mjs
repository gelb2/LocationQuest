// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// Read the two existing game outputs in parallel. No extra connection to the
// speakers, no generated tones, and no access to the microphone or other tabs.
export async function measureEffects() {
  const chunks = performance.getEntriesByType('resource').filter(r => /\/assets\/audio-[^/]+\.js$/.test(r.name));
  const { audio } = Object.assign({}, ...await Promise.all(chunks.map(r => import(r.name))));
  if (!audio?.ctx) throw Error('전투 음향 장치 미확인, 모듈 요청 ' + chunks.length);
  if (audio.modeGain !== 1) throw Error('전투 효과음이 닫혀 있습니다. modeGain=' + audio.modeGain);
  const context = audio.ctx;
  const meter = context.createAnalyser();
  meter.fftSize = 2048;
  const buffer = new Float32Array(meter.fftSize);
  const start = context.currentTime, now = performance.now();
  let peak = 0, energy = 0, samples = 0, nonSilent = 0, last = start;
  const outputs = [audio.outlet, audio.blastLimiter, audio.mainGunOutlet];
  try {
    for (const node of outputs) node.connect(meter);
    while (performance.now() - now < 5000 && (context.currentTime - start < 2 || nonSilent < 3)) {
      await new Promise(resolve => setTimeout(resolve, 40));
      if (context.currentTime <= last) continue;
      last = context.currentTime;
      meter.getFloatTimeDomainData(buffer);
      let sum = 0;
      for (const v of buffer) {
        peak = Math.max(peak, Math.abs(v));
        sum += v * v;
      }
      samples++;
      energy += sum;
      if (sum / buffer.length > 1e-8) nonSilent++;
    }
    return { state: context.state, seconds: last - start, rate: context.sampleRate, samples, nonSilent,
      peak, rms: samples ? Math.sqrt(energy / (samples * buffer.length)) : 0 };
  } finally {
    for (const node of outputs) node.disconnect(meter);
    meter.disconnect();
  }
}
