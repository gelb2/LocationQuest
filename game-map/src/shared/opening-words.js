// 정본: [첫 화면의 준비](../../../design/UI-CANON.md#첫-화면의-준비)
// 지도를 여는 동안 멈추거나 열지 못했을 때의 글. 웹은 파일을 통신으로 받는다. 기기에 든 파일을 읽는 설치판의 빌드는 이 파일을 제 글로 바꿔 넣는다.

/** 번역 파일도 받지 못한 때에 쓰므로 로딩 막이 네 언어를 들고 있는다: [안내, 단추]. */
export const stalledCover = {
  ko: ['통신이 멈췄습니다. 인터넷 연결을 확인하고 다시 시도하세요.', '다시 시도'],
  en: ['The connection has stalled. Check your internet connection and try again.', 'Try again'],
  ja: ['通信が止まりました。インターネット接続を確認して、もう一度お試しください。', '再試行'],
  de: ['Die Verbindung steht still. Prüfe deine Internetverbindung und versuche es erneut.', 'Erneut versuchen'],
};

/** 로딩 막이 없는 화면의 안내. */
export const stalledMap = { title: '통신이 멈췄습니다.', action: '인터넷 연결을 확인하고 다시 여세요.' };

/** 열지 못한 원인마다의 제목과 할 일. `lost` 는 끊긴 그래픽, `graphics` 는 만들지 못한 3D 화면, `files` 는 받지 못한 파일이다. */
export const openingFailures = {
  lost: { title: '기기의 메모리가 모자라 지도가 닫혔습니다.', action: '다른 앱과 탭을 닫고 다시 여세요.' },
  graphics: { title: '3D 화면을 만들지 못했습니다.', action: '다른 탭을 닫고 브라우저를 완전히 종료한 뒤 다시 여세요.' },
  files: { title: '지도 파일을 받지 못했습니다.', action: '인터넷 연결을 확인하고 다시 여세요.' },
};
