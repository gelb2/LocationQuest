// 정본: [안개와 그리는 끝](../../../design/RENDERING-STRATEGY-CANON.md#안개와-그리는-끝)
// 먼 산줄기의 윤곽을 페이지의 스레드 밖에서 구한다. 높이 자료는 처음에 한 번 받고, 결과를 담을 배열은 페이지가 보낸 것을 채워 돌려준다.
import { ridgeProfile } from './far-ridge-profile.js';

let land;
onmessage = ({ data }) => {
  if (data.land) land = data.land;
  else postMessage(ridgeProfile(data.rows, land, data.eye, data.shape), [data.rows.buffer]);
};
