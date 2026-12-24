// 정본: [전투 단추](../../../design/BATTLE-CANON.md#전투-단추)
// 24칸 격자에 선으로 그린 그림 한 벌. 색과 굵기는 쓰는 단추가 정하고, 선의 끝과 모서리는 모두 둥글다.
const drawings = {
  // 조작 단추
  main: 'M3 19.5v-7C3 10 4 8 5 6.5 6 8 7 10 7 12.5v7zM3 16.5h4M10 19.5V10c0-2.8 1-5 2-6.5 1 1.5 2 3.7 2 6.5v9.5zM10 16.5h4M17 19.5v-7c0-2.5 1-4.5 2-6 1 1.5 2 3.5 2 6v7zM17 16.5h4',
  missile: 'M12 2.5c1.8 2 2.6 4.4 2.6 7V17H9.4V9.5c0-2.6.8-5 2.6-7zM9.4 8.5h5.2M9.4 12 5.5 15.8V19l3.9-2M14.6 12l3.9 3.8V19l-3.9-2M12 19.7v1.8',
  target: 'M18.5 12a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0zM12 2.5v5M12 16.5v5M2.5 12h5M16.5 12h5',
  lock: 'M13.3 12a1.3 1.3 0 1 1-2.6 0 1.3 1.3 0 0 1 2.6 0z',
  next: 'm5 6 6 6-6 6M13 6l6 6-6 6',
  command: 'M14.4 12a2.4 2.4 0 1 1-4.8 0 2.4 2.4 0 0 1 4.8 0zM8.8 5.9 12 2.7l3.2 3.2M8.8 18.1l3.2 3.2 3.2-3.2M5.9 8.8 2.7 12l3.2 3.2M18.1 8.8l3.2 3.2-3.2 3.2',
  // 늘 떠 있는 단추
  pause: 'M6.5 4.5H10v15H6.5zM14 4.5h3.5v15H14z',
  resume: 'M7.5 4.5v15l12-7.5z',
  records: 'M6 3h8.5L18.5 7v14H6zM14.5 3v4h4M9 11.5h6.5M9 15h6.5M9 18.3h3.5',
  music: 'M9.2 17.6V5.6l9.6-2.1v12M9.2 9.3l9.6-2.1M9.2 17.6a2.7 2.7 0 1 1-5.4 0 2.7 2.7 0 0 1 5.4 0zM18.8 15.5a2.7 2.7 0 1 1-5.4 0 2.7 2.7 0 0 1 5.4 0z',
  explore: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM15.8 8.2l-2.2 5.4-5.4 2.2 2.2-5.4z',
  // 명령 메뉴와 멈춤 화면
  goal: 'M5.5 21.5v-18M5.5 4.6c4.2-2.2 7.8 2.2 13 0v9c-5.2 2.2-8.8-2.2-13 0',
  drive: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM14.3 12a2.3 2.3 0 1 1-4.6 0 2.3 2.3 0 0 1 4.6 0zM3.2 10.7l6.6.7M20.8 10.7l-6.6.7M12 14.3V21',
  view: 'M2.5 12C5 7.6 8.3 5.5 12 5.5s7 2.1 9.5 6.5c-2.5 4.4-5.8 6.5-9.5 6.5S5 16.4 2.5 12zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  all: 'M12 2.5 7.5 8h9zM3 12h18M6.8 17.2h10.4a2.1 2.1 0 0 1 0 4.2H6.8a2.1 2.1 0 0 1 0-4.2zM9 17.2v-2.4h5.2v2.4M14.2 15.8h4.3',
  ground: 'M5.8 14.5h12.4a3 3 0 0 1 0 6H5.8a3 3 0 0 1 0-6zM7.5 14.5V9.8h7.8v4.7M15.3 11.4h6.2M10 9.8V7.5h3v2.3M7.3 17.5h9.4',
  air: 'M12 2.5c1 1.4 1.4 3 1.4 5v3l7.6 5v2l-7.6-2.2v3.2l2.4 1.8v1.2L12 20.6l-3.8.9v-1.2l2.4-1.8v-3.2L3 17.5v-2l7.6-5v-3c0-2 .4-3.6 1.4-5z',
  weapons: 'M9.5 6h11M9.5 12h11M9.5 18h11M3.5 6h2M3.5 12h2M3.5 18h2',
  auto: 'M4.2 10.5A8 8 0 0 1 18.6 7.4M19.8 13.5A8 8 0 0 1 5.4 16.6M18.9 3.2v4.4h-4.4M5.1 20.8v-4.4h4.4M13.3 12a1.3 1.3 0 1 1-2.6 0 1.3 1.3 0 0 1 2.6 0z',
  manual: 'M14.8 5.3a2.8 2.8 0 1 1-5.6 0 2.8 2.8 0 0 1 5.6 0zM12 8.1v5.9M7.5 14h9a3.5 3.5 0 0 1 3.5 3.5v3H4v-3A3.5 3.5 0 0 1 7.5 14z',
  rebuild: 'M3 20.5h18M5.5 20.5v-14l7-3v17M12.5 10.5h6v10M8 9.5h2M8 13h2M8 16.5h2M15.2 14h.8M15.2 17.3h.8',
  high: 'M6.5 9.5 12 4l5.5 5.5M6.5 15.5 12 10l5.5 5.5M5 20.5h14',
  front: 'M4 11.5h16v5H4zM7.3 11.5 9 6.5h6l1.7 5M4 16.5v3.8h3.6v-3.8M16.4 16.5v3.8H20v-3.8M12 6.5v-3',
  gunner: 'M3.5 8V3.5H8M16 3.5h4.5V8M20.5 16v4.5H16M8 20.5H3.5V16M12 7.5v9M7.5 12h9',
  route: 'M7.5 18.5a2.3 2.3 0 1 1-4.6 0 2.3 2.3 0 0 1 4.6 0zM21.1 5.5a2.3 2.3 0 1 1-4.6 0 2.3 2.3 0 0 1 4.6 0zM7.5 18.5h8.6a3.2 3.2 0 0 0 0-6.5H7.9a3.2 3.2 0 0 1 0-6.5h8.6',
  map: 'm3 6 6-2.5L15 6l6-2.5V18l-6 2.5L9 18l-6 2.5zM9 3.5V18M15 6v14.5',
  sound: 'M4 9.5v5h3.6l4.9 4v-13l-4.9 4zM16 9a4.2 4.2 0 0 1 0 6M18.7 6.3a8 8 0 0 1 0 11.4',
  armory: 'M3 20.5V9l9-5.5L21 9v11.5zM8 20.5v-5.2c0-1.4.5-2.5 1.3-3.5.8 1 1.3 2.1 1.3 3.5v5.2M13.4 20.5v-5.2c0-1.4.5-2.5 1.3-3.5.8 1 1.3 2.1 1.3 3.5v5.2',
  // 수동 전술 지정 타격. 이름은 breach.js 의 strikes 와 같다.
  escortDeploy: 'M6 16h12a2.6 2.6 0 0 1 0 5.2H6A2.6 2.6 0 0 1 6 16zM8 16v-3.6h6.6V16M14.6 13.8h6M8.3 2.8l3 3 3-3M8.3 6.6l3 3 3-3',
  iffSpoof: 'M3.5 8h16M15.5 4l4 4-4 4M20.5 16h-16M8.5 12l-4 4 4 4',
  cruiseSalvo: 'M20.8 3.2c-2.4.1-4.3.9-5.9 2.5l-7.4 7.4 3.4 3.4 7.4-7.4c1.6-1.6 2.4-3.5 2.5-5.9zM10.5 10.1 6.3 10l-2.2 2.2 3.4.9M13.9 13.5l.1 4.2-2.2 2.2-.9-3.4M7 17l-3.8 3.8M3.2 16.2l1-1M7.8 20.8l1-1',
  rodsFromGod: 'M12 2.5 13.6 5v9.5L12 18l-1.6-3.5V5zM5 3.5v7M19 3.5v7M3.5 21.5h17M5.8 15.3l2 2.6M18.2 15.3l-2 2.6',
  // 쓸 수 없는 단추 위의 빗금
  off: 'M4 4l16 16',
};
export const iconNames = Object.keys(drawings);

/** 문서에 한 번만 넣는 그림 모음. 단추는 `icon()` 으로 이것을 가리킨다. */
export function openIcons() {
  if (document.getElementById('battle-icons')) return;
  const sheet = document.createElement('div');
  sheet.id = 'battle-icons';
  sheet.hidden = true;
  sheet.innerHTML = '<svg aria-hidden="true">' + iconNames.map(name => `<symbol id="bi-${name}" viewBox="0 0 24 24"><path d="${drawings[name]}"/></symbol>`).join('') + '</svg>';
  document.body.append(sheet);
}
export const iconRef = name => '#bi-' + name;
/** 이름은 단추의 aria-label 이 맡고 그림은 읽지 않는다. */
export const icon = (name, more = '') => `<svg class="battle-icon${more && ' ' + more}" aria-hidden="true"><use href="${iconRef(name)}"/></svg>`;
/** 그림 모음이 없는 화면(탐색의 음악 단추와 시계)이 쓰는 같은 그림. */
export const ownIcon = name => `<svg class="line-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${drawings[name]}"/></svg>`;
/** `innerHTML` 을 쓰지 않는 화면(argos/hud.js)이 붙이는 같은 그림. */
export function iconNode(name) {
  const [svg, use] = ['svg', 'use'].map(tag => document.createElementNS('http://www.w3.org/2000/svg', tag));
  svg.setAttribute('class', 'battle-icon');
  svg.setAttribute('aria-hidden', 'true');
  use.setAttribute('href', iconRef(name));
  svg.append(use);
  return svg;
}

const options = {
  '목적지': 'goal', '사격': 'main', '조종': 'drive', '시점': 'view',
  '전부': 'all', '양용': 'all', '지상': 'ground', '공중': 'air', '무기별': 'weapons',
  '자동': 'auto', '직접': 'manual', '도시 복구': 'rebuild', '열람 기록': 'records',
  '초고도': 'high', '전면': 'front', '포수': 'gunner',
  '짧은 길': 'route', '중간 길': 'route', '긴 길': 'route', '큰 지도': 'map',
};
/** 명령 칸의 그림. 광주의 목적지처럼 장소 이름이 적히는 칸은 깃발이다. */
export const optionIcon = label => iconRef(options[label] ?? 'goal');
