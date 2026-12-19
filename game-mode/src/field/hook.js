// 시험장(?field=gwangju)과 원본 코드가 만나는 자리. 시험장을 열지 않으면 field.ready 가 거짓이라 원본 코드가 그대로 돈다.
// 정본: [게임 모드](../../README.md#광주-시험장)
const query = new URLSearchParams(location.search);

export const field = {
  id: query.get('field') === 'gwangju' || query.has('battle') ? 'gwangju' : null,
  sim: query.get('sim') === '1' || query.get('battle') === 'auto',
  seed: Math.max(1, Math.floor(Number(query.get('seed')) || 1)),
  ready: false,      // 지도 자료를 다 세운 뒤 참이 된다
  clock: 0,          // 시험장의 게임 시각(초). 늦춘 발사도 이 시각으로 예약한다
  queue: [],
};

/** 원본의 setTimeout 자리. 시험장에서는 게임 시각으로 예약해 같은 씨앗이 같은 결과를 낸다. */
export function after(ms, run) {
  if (!field.ready) { setTimeout(run, ms); return; }
  field.queue.push({ at: field.clock + ms / 1000, run });
}
