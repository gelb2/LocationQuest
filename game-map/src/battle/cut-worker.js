// 정본: [큰 건물은 미리 잘라 둔다](../../../design/BATTLE-CANON.md#큰-건물은-미리-잘라-둔다)
import { cutJob, release, warmJob } from './cut-job.js';

self.onmessage = ({ data }) => {
  // 화면이 다 쓴 자리를 넘겨주면 여기서 버린다.
  if (data.spent) return;
  try {
    const made = cutJob(data);
    self.postMessage({ id: data.id, ...made }, [made.buffer]);
    for (const { index, attributes } of data.parts) { release(index); for (const { array } of attributes) release(array); }
  } catch (error) { self.postMessage({ id: data.id, error: String(error) }); }
};
// 자르는 코드를 로딩에서 여러 번 돌려 둔다. 화면은 이 결과로 거는 코드도 한 번 돌린다.
let ready;
for (let i = 0; i < 6; i++) ready = cutJob(warmJob());
self.postMessage({ ready }, [ready.buffer]);
