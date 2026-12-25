<section id="boot" aria-labelledby="boot-title" data-loading>
  <picture id="boot-poster">
    <source media="(pointer: coarse) and (max-width: 500px), (pointer: coarse) and (max-height: 500px)" srcset="/game-map/entry/seoul-phone.webp">
    <source media="(max-width: 720px) and (orientation: portrait) and (pointer: fine)" srcset="/game-map/entry/seoul-mobile.webp">
    <img src="/game-map/entry/seoul.webp" alt="" fetchpriority="high" elementtiming="서울 출발" width="1920" height="1080">
  </picture>
  <div class="boot-loading">
    <svg class="boot-compass" width="56" height="56" viewBox="0 0 56 56" fill="none" aria-hidden="true">
      <circle cx="28" cy="28" r="24" stroke="currentColor" opacity=".24"/>
      <path d="M28 0v8m0 40v8M0 28h8m40 0h8" stroke="currentColor"/>
      <circle class="boot-sweep" cx="28" cy="28" r="24" stroke="#ffba62" stroke-width="2" stroke-dasharray="42 109"/>
      <path d="m28 14 8 24-8-5-8 5Z" fill="currentColor" transform="rotate(30 28 28)"/>
    </svg>
    <strong elementtiming="서울 로딩">NOW LOADING</strong>
    <span class="boot-phase" role="status" aria-live="polite" aria-atomic="true">서울 지도를 불러오는 중</span>
    <div class="boot-counts" hidden>
      <label data-work="tiles">지도 <progress></progress><span>—</span></label>
      <label data-work="models">모형 <progress></progress><span>—</span></label>
      <label data-work="effects">효과음 <progress></progress><span>—</span></label>
    </div>
    <p class="boot-stalled" role="alert"></p>
    <a class="boot-late" href="">통신이 멈췄습니다. 인터넷 연결을 확인하고 여기를 눌러 다시 시도하세요.</a>
    <button class="boot-retry" type="button" hidden>다시 시도</button>
  </div>
  <h1 id="boot-title">LocationQuest</h1>
  <p class="boot-description">공공 자료로 그린 서울과 경기도 광주시를 탐색하거나 ARGOS 전투에 들어갑니다.</p>
  <nav class="boot-choices" aria-label="시작" inert>
    <a href="/game-map/index.html?city=seoul&amp;view=3d" data-entry="explore">서울 탐색</a>
    <a href="/game-map/index.html?city=seoul&amp;view=3d&amp;operation=1" data-entry="battle">ARGOS 투입</a>
  </nav>
  <nav class="boot-links" aria-label="다른 화면" inert>
    <a href="/game-map/index.html?city=gwangju&amp;view=3d">경기도 광주시</a>
    <a href="/game-map/index.html?city=gwangju&amp;view=3d&amp;battle=1">경기 광주 전투</a>
    <a href="/account">내 코스</a>
    <a href="/connect">AI 연결</a>
    <a href="/game-mode">전차 시안</a>
    <a href="/licenses">라이선스</a>
  </nav>
</section>
