// 정본: [시뮬레이터 값을 기기 값으로 바꾸는 법](../../design/RENDERING-STRATEGY-CANON.md#시뮬레이터-값을-기기-값으로-바꾸는-법)
// 맥(M4 Pro)의 시뮬레이터에서 잰 한 장의 시간을 기기의 한 장으로 바꾼다. 파일을 읽지 않는 셈만 둔다.
import { judge } from './budget.mjs';
import { busiest, median } from './middle.mjs';

/** 배수의 기준이 되는 맥. 다른 맥에서 잰 값에는 이 배수를 쓰지 않는다. */
export const bench = { chip: 'Apple M4 Pro', cores: 12, gpuCores: 16 };
/** 아이폰의 CPU는 2026-12-31 을지로 실측 비율이고, WebGL과 GPU는 같은 여섯 구간의 전체 프레임 시간에 맞춘 배수다. 아이패드는 기존 추정값을 쓴다. */
export const scales = {
  iphone: { name: '아이폰 에어', cpu: 1.85, webgl: 0.11, gpu: 1.86, measured: ['cpu'], picture: [1440, 663] },
  ipad: { name: '아이패드 에어 13형(M2)', cpu: 1.67, webgl: 1.67, gpu: 2, measured: [], picture: [1387, 1040] },
};
/** 바퀴를 떠나는 자리(위도, 경도). 도심은 을지로이고 한강 옆은 작전 장소의 한강공원(battle/argos-places.json)이다. */
export const spots = { city: '37.566344,126.990997', river: '37.5284,126.9329' };
/** 환산 시간의 여유 비율. 2026-12-31 보정에서 가장 짧게 맞힌 구간은 실측보다 약 19.18% 짧았다. */
export const shortfall = 0.20;
/**
 * 기기의 한 장(ms). `main` 은 웹 메인 스레드의 계산, `webgl` 은 GPU 프로세스의 WebGL 처리 스레드, `gpu` 는 그래픽 칩이 쓴 시간이다.
 * 열이 오른 아이폰에서는 셋이 거의 차례로 이어져, 가장 큰 것 하나가 아니라 합이 한 장의 시간과 맞는다. 메인이 WebGL 을 기다린 시간은 `webgl` 과 `gpu` 에 이미 들어 있다.
 */
export const onDevice = ({ cpu, webgl: gl, gpu: chip }, { main, webgl, gpu }) => (gl === cpu ? cpu * (main + webgl) : cpu * main + gl * webgl) + chip * gpu;
/** 그림자를 다시 그린 장에 더 든 맥의 ms 셋을 기기의 ms 로 바꾼다. 못 잰 칸이 있으면 undefined 다. 흔들려 음수로 나온 칸은 0으로 본다. */
export const redrawOf = (scale, extra) => ['main', 'webgl', 'gpu'].every(key => Number.isFinite(extra?.[key])) ? onDevice(scale, Object.fromEntries(['main', 'webgl', 'gpu'].map(key => [key, Math.max(0, extra[key])]))) : undefined;
/** 셈이 짧게 맞힌 만큼을 더한 한 장(ms). 판정에는 이 값만 쓴다. */
export const judged = (scale, part) => onDevice(scale, part) / (1 - shortfall);
const good = value => Number.isFinite(value) && value > 0;
/** 한 회차의 구간들에서 가장 느린 구간의 초당 장수. */
export const slowest = (scale, sections) => Math.min(...sections.map(part => 1000 / judged(scale, part)));

/** 환산으로 낸 원자료(`raw.scaled`)를 다시 셈해 본다. 거절할 까닭을 `no(자리, 까닭)` 으로 말한다. */
export function judgeScaled(no, at, { check, verdict }, raw) {
  const { scaled } = raw, river = check.endsWith('-river'), scale = scales[check.replace('floor/', '').replace(/-river$/, '')];
  if (!scale) { no(at, '환산으로 재지 않는 기기'); return; }
  if (!scaled || !Array.isArray(scaled.rounds)) { no(at, '환산에 쓴 구간별 값이 없음'); return; }
  if (scaled.bench?.chip !== bench.chip || scaled.bench?.gpuCores !== bench.gpuCores) no(at, `배수의 기준이 아닌 맥에서 잼(${scaled.bench?.chip}, 그래픽 코어 ${scaled.bench?.gpuCores})`);
  if (scaled.renderer !== 'gpu') no(at, `그래픽 칩으로 그렸는지 확인되지 않음(${scaled.renderer})`);
  if (JSON.stringify(scaled.picture) !== JSON.stringify(scale.picture)) no(at, `그림 크기 ${scaled.picture}이 기기의 ${scale.picture}과 다름`);
  if (scaled.meter !== true) no(at, 'FPS 표시를 켜고 재지 않음');
  for (const [i, sections] of scaled.rounds.entries()) {
    if (!Array.isArray(sections) || sections.length !== 6 || sections.some(part => !good(part?.main) || !good(part?.webgl) || !good(part?.gpu))) { no(at, `${i + 1}번째 회차에 빠진 구간이 있음`); continue; }
    if (Math.abs(slowest(scale, sections) - raw.runs?.[i]) > .11) no(at, `${i + 1}번째 회차의 초당 장수가 구간별 값에서 다시 셈한 ${slowest(scale, sections)}장과 다름`);
  }
  if ((raw.river === true) !== river || raw.place !== spots[river ? 'river' : 'city']) no(at, `${river ? '한강 옆' : '도심'}에서 재지 않음(${raw.place})`);
  if (scaled.rounds.length !== raw.runs?.length) no(at, '회차의 수가 다름');
  if (verdict !== 'pass') return;
  const each = scaled.rounds.map(lap => lap.map(part => onDevice(scale, part))), worst = each[0]?.length ? Math.max(...each[0].map((_, i) => median(each.map(lap => lap[i])))) : NaN;
  const { over, crowded, missing, spike } = judge({ total: worst, redraw: redrawOf(scale, scaled.redraw), frame: { calls: busiest(scaled.rounds, 'calls'), triangles: busiest(scaled.rounds, 'triangles') }, parts: raw.parts, river });
  if (river && raw.parts?.water?.none) no(at, '한강 옆 회차인데 물이 장면에 없음');
  if (Object.entries(raw.parts ?? {}).some(([name, part]) => part.none && name !== 'water')) no(at, '물이 아닌 항목을 장면에 없다고 적음');
  if (missing.length) no(at, `항목을 재지 않았는데 통과로 적음: ${missing.join(', ')}`);
  if (over.length) no(at, `예산을 넘긴 항목이 있는데 통과로 적음: ${over.map(({ name }) => name).join(', ')}`);
  if (spike?.by > 0) no(at, `그림자를 다시 그린 장이 예산보다 ${spike.by}ms 긴데 통과로 적음`);
  if (crowded.length) no(at, `드로우콜이나 트리스가 상한을 넘었는데 통과로 적음: ${crowded.map(({ name, what }) => name + ' ' + what).join(', ')}`);
}
