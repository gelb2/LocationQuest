// 정본: [메모리와 끊김](../../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import { preparationQueue } from '../flyover.js';
import { flightCalm, flightLoading, flightWork } from './flight.js';

/** 모드와 지도를 가린 화면에 맞춰 다음 준비 작업을 예약한다. */
export function mapPreparation(gate, mode, flightWaiting) {
  const loadingQueue = preparationQueue(flightLoading);
  const calmQueue = preparationQueue(flightCalm);
  const exploringQueue = preparationQueue(flightWork, undefined, undefined, .25);
  const playingQueue = preparationQueue(flightWork);
  // 지도를 가린 작전 화면과 정지된 로딩 막은 화면 갱신을 기다리지 않는다.
  const coveredQueue = preparationQueue(flightLoading, next => setTimeout(next, 1));
  return {
    coveredQueue,
    prepare(work) {
      const guest = mode();
      if (gate.behindOperation || guest?.starting && gate.veiled) return coveredQueue(work);
      // 움직이는 오프닝은 화면 갱신 차례에 가장 짧은 몫만 쓴다.
      if (guest?.calm) return calmQueue(work);
      // 움직이는 비행은 화면 갱신 차례에 일을 놓는다.
      if (guest?.starting || guest?.leaving || flightWaiting()) return loadingQueue(work);
      if (guest?.now && !guest.readying) return playingQueue(work);
      return exploringQueue(work);
    },
  };
}
