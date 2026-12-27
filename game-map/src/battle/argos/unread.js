// 정본: [아르고스 기록](../../../../design/BATTLE-CANON.md#아르고스-기록)
// 아직 열어 보지 않은 새 문건. 새로 열린 제로데이 장과 새로 쌓인 뉴스다. 하나라도 있으면 상태 글 위에 알림을 띄운다.

export function unreadRecords(state, persist, view) {
  const tell = () => view.unread?.(state.unreadNews || state.unreadChapters.size > 0);
  return {
    tell,
    /** 새 문건이 들어왔다. `document` 는 장의 번호나 'news' 다. */
    filed(document) {
      if (document === 'news') state.unreadNews = true;
      else state.unreadChapters.add(document);
      persist();
      tell();
    },
    /** 사용자가 열람 기록에서 그 문건을 보았다. */
    seen(document) {
      if (!(document === 'news' ? state.unreadNews : state.unreadChapters.has(document))) return;
      if (document === 'news') state.unreadNews = false;
      else state.unreadChapters.delete(document);
      persist();
      tell();
    },
  };
}
