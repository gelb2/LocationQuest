// 정본: [이어진 지도](../../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
/** 이미 열린 지도에서 자리를 옮길 때 가운데 판에 진행 막대를 넣고, 판이 떠 있는 동안 `parts` 를 잠근다.
 * 판은 새 자리를 고르거나 지도를 닫을 때도 걷히므로, 잠금은 판에 막대가 보이는지만 따른다.
 * 돌려주는 함수는 남은 조각의 수를 받을 때마다 부른다. 처음 부를 때 `show` 로 판을 띄운다. 조각 말고도 기다릴 것(`waiting`)이 있으면 바로 띄운다. */
export function movingCover(overlay, parts) {
  const bar = document.createElement('progress');
  bar.className = 'moving';
  const follow = () => {
    const on = !overlay.hidden && bar.parentNode === overlay;
    for (const part of parts) if (part) part.inert = on;
  };
  new MutationObserver(follow).observe(overlay, { attributes: true, attributeFilter: ['hidden'], childList: true });
  return (show, waiting) => {
    let most = 0, shown = 0;
    const step = left => {
      // 조각은 다 서 있어 판을 띄우지 않았다.
      if (left < 0 && !most) return;
      if (!most) {
        show();
        bar.setAttribute('aria-label', overlay.textContent);
        overlay.append(bar);
      }
      // 조각이 다 선 뒤에 그림을 GPU에 올리는 일이 남으므로 그 몫을 하나 더 센다. 다 올리면 -1 이 온다. 볼 조각이 늘어도 뒤로 가지 않는다.
      most = Math.max(most, left, 1);
      shown = Math.max(shown, (most - left) / (most + 1));
      bar.value = shown;
    };
    if (waiting) step(1);
    return step;
  };
}
