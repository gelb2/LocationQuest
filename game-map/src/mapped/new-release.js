// 정본: [서비스 화면](../../../design/UI-CANON.md#서비스-화면)
import { releaseOf } from './open-failure.js';

/** 이만큼(ms) 떠나 있다 돌아오면 서버에 이 화면의 파일이 남아 있는지 묻는다. */
const away = 30000;

/** 앱을 켜 둔 사이 새 판이 나왔는지 돌아올 때마다 본다. 배포하면 앞 판의 파일이 없어지므로 첫 모듈의 주소만 묻는다. 새 판이면 `onNew` 를 한 번 부른다. */
export function watchRelease(onNew, { page = document, ask = fetch, now = () => performance.now() } = {}) {
  const release = releaseOf(page);
  if (!release) return;
  let left, told = false;
  page.addEventListener('visibilitychange', async () => {
    if (page.hidden) { left = now(); return; }
    if (told || left === undefined || now() - left < away) return;
    const answer = await ask(release, { method: 'HEAD', cache: 'no-store' }).catch(() => undefined);
    if (told || answer?.status !== 404) return;
    told = true;
    onNew();
  });
}
