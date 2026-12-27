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

// 자체 곡 재생과 기기 파일 선택은 원래 재생기가 맡고, 유튜브 주소 칸은 두지 않는다.
export const byAddress = false;
export const youtubeItems = () => [];
const nothing = () => undefined;
export { nothing as parseYouTube, nothing as saveYouTube, nothing as removeYouTube, nothing as youtubeTrack, nothing as youtubePage };
