// 원본 화면의 패널·조준경·터치 자리(game-mode/index.html)를 지도 화면에 그대로 얹는다.
import page from '../../../game-mode/index.html?raw';
import '../../../game-mode/style.css';
import './battle.css';

/** 지도의 보안 정책은 문서 안의 style 속성을 막는다. 속성을 떼고 같은 값을 스크립트로 적는다. */
export function ownStyles(root) {
  for (const element of root.querySelectorAll('[data-style]')) { element.style.cssText = element.dataset.style; delete element.dataset.style; }
}
export function openHud(canvas, city) {
  const body = page.slice(page.indexOf('<body>') + 6, page.indexOf('<script')).replace(/<canvas[^>]*><\/canvas>/, '').replaceAll(' style="', ' data-style="');
  const hud = document.createElement('div');
  hud.id = 'battle-hud';
  hud.innerHTML = body;
  ownStyles(hud);
  document.body.append(hud);
  document.body.dataset.battle = city.id;
  canvas.id = 'gl';
  // 지도가 열릴 때까지 로딩 문구만 보인다.
  hud.style.visibility = 'hidden';
  return () => { hud.style.visibility = ''; };
}
