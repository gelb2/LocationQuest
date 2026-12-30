<section id="boot" data-tongue data-loading aria-label="NOW LOADING">
  <div class="boot-loading">
    <span class="boot-compass" aria-hidden="true">
      <svg width="56" height="56" viewBox="0 0 56 56" fill="none">
        <circle cx="28" cy="28" r="24" stroke="currentColor" opacity=".24"/>
        <path d="M28 0v8m0 40v8M0 28h8m40 0h8" stroke="currentColor"/>
        <path d="m28 14 8 24-8-5-8 5Z" fill="currentColor" transform="rotate(30 28 28)"/>
      </svg>
      <svg class="boot-sweep" width="56" height="56" viewBox="0 0 56 56" fill="none">
        <circle cx="28" cy="28" r="24" stroke="#ffba62" stroke-width="2" stroke-dasharray="42 109"/>
      </svg>
    </span>
    <strong elementtiming="서울 로딩">NOW LOADING</strong>
    <span class="boot-phase" data-say="서울 지도를 불러오는 중" role="status" aria-live="polite" aria-atomic="true">서울 지도를 불러오는 중</span>
    <div class="boot-counts" hidden>
      <label data-work="tiles"><b data-say="지도">지도</b> <progress></progress><span>—</span></label>
      <label data-work="models"><b data-say="모형">모형</b> <progress></progress><span>—</span></label>
      <label data-work="effects"><b data-say="효과음">효과음</b> <progress></progress><span>—</span></label>
    </div>
    <p class="boot-stalled" role="alert"></p>
    <a class="boot-late" href="">통신이 멈췄습니다. 인터넷 연결을 확인하고 여기를 눌러 다시 시도하세요.</a>
    <button class="boot-retry" type="button" data-say="다시 시도" hidden>다시 시도</button>
  </div>
</section>
