// 서울 탐색과 아르고스만 여는 앱에서 웹의 도시 전환, 외부 재생 목록과 광고를 제외한다.
export const skyAdsEnabled = () => false;
export function turnCity(choices) {
  choices?.querySelector('.boot-turn')?.remove();
  choices?.querySelector('a[href*="city=gwangju"]')?.remove();
  const description = choices?.closest('#boot')?.querySelector('.boot-description');
  if (description) {
    description.removeAttribute('data-say');
    // 숨은 설명도 두 단추와 같은 번역을 쓴다. 언어를 바꿔도 광주 안내가 되살아나지 않는다.
    description.replaceChildren();
    for (const link of choices.querySelectorAll('[data-entry]')) {
      if (description.childNodes.length) description.append(' · ');
      const label = description.ownerDocument.createElement('span');
      label.dataset.say = link.dataset.say;
      label.textContent = link.textContent;
      description.append(label);
    }
  }
}

// 앱은 지도를 기기에 든 파일에서 읽는다. 늦어지거나 열지 못한 때의 글에 인터넷과 브라우저를 적지 않는다(game-map/src/shared/opening-words.js 대신 쓴다).
export const stalledCover = {
  ko: ['불러오는 데 시간이 걸립니다.', '다시 시도'],
  en: ['Loading is taking a while.', 'Try again'],
  ja: ['読み込みに時間がかかっています。', '再試行'],
  de: ['Das Laden dauert länger.', 'Erneut versuchen'],
};
export const stalledMap = { title: '불러오는 데 시간이 걸립니다.' };
export const openingFailures = {
  lost: { title: '그래픽 연결이 끊겨 지도가 닫혔습니다.' },
  graphics: { title: '3D 화면을 만들지 못했습니다.', action: '앱을 완전히 종료한 뒤 다시 여세요.' },
  files: { title: '지도 파일을 열지 못했습니다.' },
};
/** 첫 스크립트가 늦을 때 첫 화면의 HTML 이 보이는 링크. */
export const lateLink = '불러오는 데 시간이 걸립니다. 여기를 눌러 다시 시도하세요.';

// 자체 곡 재생과 기기 파일 선택은 원래 재생기가 맡고, 유튜브 주소 칸은 두지 않는다.
export const byAddress = false;
export const youtubeItems = () => [];
const nothing = () => undefined;
export { nothing as parseYouTube, nothing as saveYouTube, nothing as removeYouTube, nothing as youtubeTrack, nothing as youtubePage };
