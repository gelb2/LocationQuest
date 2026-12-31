// 정본: [타임랩스](../../../../design/LIGHTING-EFFECTS-CANON.md#타임랩스)
export const battleClockLayout = {
  positionKey: 'lq-battle-clock-position',
  blockers: '#stick-zone, #fire-pad button, #battle-breach button, .breach-gauge, #battle-map, #battle-cam, #battle-ticker, #battle-log, '
    + '#battle-meter, #battle-pause, #battle-hints, #battle-ammo, #battle-hud .field-status, .music-key, .music-player, #go-home, '
    + '.command-title, .command-cell, .command-sound, .command-foot, #battle-debrief[open]',
  watched: '#battle-ticker, #stick-zone, #battle-hud, #battle-breach, #battle-map, #battle-meter, .music-player, #battle-command, #battle-debrief',
  attributes: ['data-boot', 'data-battle', 'data-tools'],
  expanding: 'battle-ticker',
  headroom: 112,
  bounds(element, box, tallest) {
    const room = name => Math.max(box.height, parseFloat(globalThis.getComputedStyle?.(element).getPropertyValue(name)) || 0);
    // 무전은 지금까지 차지한 가장 높은 자리를 두고, 로그와 상태 줄은 꽉 찰 자리를 미리 비운다.
    const height = element.id === 'battle-ticker' ? Math.max(box.height, tallest) : element.id === 'battle-log' ? room('--battle-log-height') : box.height;
    const above = element.matches?.('.field-status') ? room('--battle-status-room') - box.height : 0;
    return { height, above };
  },
};
