// 전환 전후에 맥이 알려 준 창, 웹뷰, 문서 크기와 음악 목록을 공개 원본에서 고른 기기 곡에 대조한다.
export function checkDesktop(events, tracks, fullscreen) {
  const byName = name => events.filter(item => item.event === name);
  const frames = byName('frame'), pages = byName('desktop');
  if (frames.length !== 3 || pages.length !== 3) throw new Error('전체 화면 전환 기록이 빠졌습니다.');
  for (const [i, frame] of frames.entries()) {
    const { size, scale } = pages[i];
    if (frame.fullscreen !== (i === 1 ? !fullscreen : fullscreen)) throw new Error('창 모드 전환이 다릅니다.');
    if (frame.edge.some(value => value !== 0) || frame.webview[0] || frame.webview[1] ||
      size.some((n, k) => n !== frame.layout[k] || n !== frame.webview[k + 2] || n * scale !== frame.inner[k])) {
      throw new Error('창을 바꾼 뒤 웹 화면 가장자리에 여백이 남습니다.');
    }
  }
  const [music] = byName('player'), names = tracks.filter(track => track.audio && !track.videoId).map(track => track.title);
  if (!names.length || !music?.file || music.external || JSON.stringify(music.tracks) !== JSON.stringify(names)) {
    throw new Error('앱의 곡 목록이 기기 곡과 다릅니다.');
  }
}
