// 정본: [서비스 화면](../../../design/UI-CANON.md#서비스-화면)
const reloadedKey = 'lq:reloaded-release';
// Safari, Chrome, Firefox가 모듈 파일을 받지 못했을 때의 문장.
const missingModule = /Importing a module script failed|dynamically imported module|Unable to preload CSS/i;

/** 배포로 파일 이름이 바뀌어 열려 있던 페이지가 옛 파일을 찾은 실패인지. 전송이 끊긴 때도 모듈은 같은 오류를 낸다. */
export const lostFile = error => error?.status === 404 || missingModule.test(error?.message ?? '');

/** 지금 페이지를 이루는 첫 모듈의 이름. 배포할 때마다 달라진다. */
const releaseOf = page => page.querySelector('script[type=module][src]')?.getAttribute('src');

/** 같은 배포판에서는 한 번만 참이다. 새로 불러와도 실패하면 거짓이라 되풀이하지 않는다. */
export function shouldReload(error, { page = document, store = () => sessionStorage } = {}) {
  const release = releaseOf(page);
  if (!lostFile(error) || !release) return false;
  try {
    const kept = store();
    if (kept.getItem(reloadedKey) === release) return false;
    kept.setItem(reloadedKey, release);
    return true;
  } catch { return false; }
}

/** 원인에 맞는 제목과 사용자가 할 일. `reload` 가 참이면 단추가 페이지를 새로 불러온다. */
export function openFailure(error) {
  if (/WebGL context/i.test(error?.message ?? '')) return { title: '3D 화면을 만들지 못했습니다.', action: '다른 탭을 닫고 브라우저를 완전히 종료한 뒤 다시 여세요.', reload: true };
  if (lostFile(error)) return { title: '지도 파일을 받지 못했습니다.', action: '인터넷 연결을 확인하고 다시 여세요.', reload: true };
  return { title: '지도 자료를 열 수 없습니다.' };
}
