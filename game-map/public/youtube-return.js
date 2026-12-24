// 정본: ../../game-mode/README.md#유튜브-계정-연결
// 구글 로그인에서 돌아온 주소의 토큰을 읽는 즉시 주소에서 지우고, state 가 맞으면 떠났던 화면에 한 번 넘긴다.
(() => {
  const told = new URLSearchParams(location.hash.slice(1));
  history.replaceState(null, '', location.pathname);
  let sent, back = '/';
  try {
    sent = JSON.parse(localStorage.getItem('lq-youtube-state'));
    localStorage.removeItem('lq-youtube-state');
  } catch { /* 저장값 없음 */ }
  // 우리 화면이 보낸 로그인이 아니면 토큰을 버린다.
  if (sent && sent.state === told.get('state') && sent.until > Date.now()) {
    if (/^\/(?![/\\])/.test(sent.back)) back = sent.back;
    const token = told.get('access_token'), seconds = Number(told.get('expires_in'));
    try {
      sessionStorage.setItem('lq-youtube-token', JSON.stringify(token && seconds > 0 ? { token, until: Date.now() + seconds * 1000 } : { error: told.get('error') || 'failed' }));
    } catch { /* 저장이 막히면 연결 없이 돌아간다 */ }
  }
  location.replace(back);
})();
