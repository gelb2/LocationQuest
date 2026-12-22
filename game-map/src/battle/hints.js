const key = hint => 'lq.battleHint.' + hint.dataset.hint;

export function restoreHints(hud) {
  for (const hint of hud.querySelectorAll('#battle-hints [data-hint]')) {
    try { hint.hidden = localStorage.getItem(key(hint)) === '1'; } catch { /* 이번 전투의 안내는 보인다 */ }
  }
}

export function useHint(id, records) {
  const hint = document.getElementById(id);
  if (!hint || hint.hidden) return;
  hint.hidden = true;
  try { records?.setItem(key(hint), '1'); } catch { /* 이번 전투에서만 숨긴다 */ }
}
