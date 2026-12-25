// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
// 전투 단추가 쉬는 규칙. 숨기고 깨우는 일은 두 모드가 함께 쓰는 shared/idle.js 가 한다.
import { mountIdle as mount } from '../shared/idle.js';

const controls = '#fire-pad button, #battle-breach button, .music-key, .music-player, #timeline, #mode-switch';
export function mountIdle({ hud = document.getElementById('battle-hud'), open = () => false } = {}) {
  return mount({
    hud, attribute: 'data-battle-idle', controls, zones: controls + ', #stick-zone, #lab.open, [data-battle-lab] .hud-top',
    watched: { body: ['data-battle-lab', 'data-battle', 'data-boot'], hud: ['data-command', 'hidden'] },
    open: () => open() || hud.hasAttribute('data-command') || document.body.hasAttribute('data-battle-lab'),
  });
}
