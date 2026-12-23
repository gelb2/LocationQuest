// 정본: [터치 단추 아이콘](../../../design/BATTLE-CANON.md#터치-단추-아이콘)
// 16×16 격자에 채워 그린 그림 한 벌. 색은 쓰는 단추의 글자색이다.
const drawings = {
  // 표적 고리와 그 위에 겹치는 상태
  target: 'M7 0h2v2H7zM4 2h8v1H4zM3 3h10v1H3zM2 4h3v1H2zM11 4h3v1H11zM2 5h2v2H2zM12 5h2v2H12zM0 7h4v2H0zM12 7h4v2H12zM2 9h2v2H2zM12 9h2v2H12zM2 11h3v1H2zM11 11h3v1H11zM3 12h10v1H3zM4 13h8v1H4zM7 14h2v2H7z',
  lock: 'M7 5h2v1H7zM6 6h4v1H6zM5 7h6v2H5zM6 9h4v1H6zM7 10h2v1H7z',
  next: 'M2 4h2v1H2zM6 4h2v1H6zM2 5h3v1H2zM6 5h3v1H6zM3 6h3v1H3zM7 6h3v1H7zM4 7h3v2H4zM8 7h3v2H8zM3 9h3v1H3zM7 9h3v1H7zM2 10h3v1H2zM6 10h3v1H6zM2 11h2v1H2zM6 11h2v1H6z',
  // 늘 떠 있는 단추
  main: 'M7 0h2v2H7zM1 2h2v2H1zM6 2h4v8H6zM13 2h2v2H13zM0 4h4v6H0zM12 4h4v6H12zM0 11h4v3H0zM6 11h4v3H6zM12 11h4v3H12z',
  missile: 'M7 0h2v1H7zM6 1h4v1H6zM5 2h6v1H5zM5 3h2v1H5zM9 3h2v1H9zM5 4h6v3H5zM4 7h8v1H4zM3 8h10v1H3zM2 9h12v1H2zM2 10h3v1H2zM6 10h4v2H6zM11 10h3v1H11zM2 11h1v1H2zM13 11h1v1H13zM6 13h4v1H6zM7 14h2v2H7z',
  command: 'M7 0h2v2H7zM6 2h4v2H6zM5 4h6v1H5zM5 5h2v1H5zM9 5h2v1H9zM2 7h2v2H2zM12 7h2v2H12zM1 9h4v2H1zM11 9h4v2H11zM0 11h6v1H0zM10 11h6v1H10zM0 12h2v1H0zM4 12h2v1H4zM10 12h2v1H10zM14 12h2v1H14z',
  pause: 'M3 2h4v12H3zM9 2h4v12H9z',
  resume: 'M3 1h2v1H3zM3 2h4v1H3zM3 3h6v1H3zM3 4h8v1H3zM3 5h10v1H3zM3 6h11v1H3zM3 7h12v2H3zM3 9h11v1H3zM3 10h10v1H3zM3 11h8v1H3zM3 12h6v1H3zM3 13h4v1H3zM3 14h2v1H3z',
  records: 'M2 0h9v1H2zM2 1h10v1H2zM2 2h2v12H2zM9 2h4v1H9zM9 3h5v2H9zM12 5h2v9H12zM5 6h6v1H5zM5 8h6v1H5zM5 10h6v1H5zM5 12h4v1H5zM2 14h12v2H2z',
  music: 'M5 0h9v3H5zM5 3h2v7H5zM12 3h2v7H12zM2 10h5v1H2zM9 10h5v1H9zM1 11h6v2H1zM8 11h6v2H8zM2 13h4v1H2zM9 13h4v1H9z',
  explore: 'M5 0h6v1H5zM3 1h10v1H3zM2 2h4v1H2zM10 2h4v1H10zM2 3h3v3H2zM11 3h3v3H11zM2 6h4v1H2zM10 6h4v1H10zM2 7h12v1H2zM3 8h10v1H3zM4 9h8v1H4zM5 10h6v1H5zM6 11h4v1H6zM7 12h2v1H7zM3 14h10v2H3z',
  // 명령 메뉴와 멈춤 화면
  goal: 'M2 0h2v1H2zM2 1h10v1H2zM2 2h12v1H2zM2 3h11v1H2zM2 4h10v1H2zM2 5h11v1H2zM2 6h12v1H2zM2 7h10v1H2zM2 8h2v6H2zM0 14h6v2H0z',
  drive: 'M5 0h6v1H5zM3 1h10v1H3zM2 2h3v1H2zM11 2h3v1H11zM1 3h3v1H1zM12 3h3v1H12zM1 4h2v1H1zM13 4h2v1H13zM0 5h2v2H0zM14 5h2v2H14zM6 6h4v1H6zM0 7h16v2H0zM0 9h2v2H0zM6 9h4v1H6zM14 9h2v2H14zM7 10h2v4H7zM1 11h2v1H1zM13 11h2v1H13zM1 12h3v1H1zM12 12h3v1H12zM2 13h3v1H2zM11 13h3v1H11zM3 14h10v1H3zM5 15h6v1H5z',
  view: 'M4 1h6v2H4zM0 3h16v2H0zM0 5h2v6H0zM6 5h4v1H6zM14 5h2v6H14zM5 6h2v1H5zM9 6h2v1H9zM4 7h2v2H4zM10 7h2v2H10zM5 9h2v1H5zM9 9h2v1H9zM6 10h4v1H6zM0 11h16v2H0z',
  all: 'M7 0h2v2H7zM6 2h4v1H6zM5 3h6v1H5zM0 4h16v2H0zM5 6h6v1H5zM6 7h4v2H6zM5 9h2v1H5zM9 9h2v1H9zM3 11h10v1H3zM0 12h16v1H0zM0 13h2v1H0zM3 13h2v1H3zM6 13h2v1H6zM9 13h2v1H9zM12 13h2v1H12zM15 13h1v1H15zM0 14h16v1H0zM1 15h14v1H1z',
  ground: 'M5 3h6v1H5zM5 4h11v2H5zM5 6h6v1H5zM3 7h10v1H3zM0 8h16v2H0zM0 10h2v3H0zM14 10h2v3H14zM3 11h2v1H3zM6 11h2v1H6zM9 11h2v1H9zM12 11h1v1H12zM1 13h14v1H1z',
  air: 'M7 0h2v2H7zM6 2h4v3H6zM5 5h6v1H5zM3 6h10v1H3zM1 7h14v1H1zM0 8h16v2H0zM0 10h2v1H0zM6 10h4v3H6zM14 10h2v1H14zM4 13h8v1H4zM4 14h3v1H4zM9 14h3v1H9z',
  weapons: 'M0 1h4v3H0zM6 1h10v2H6zM0 6h4v3H0zM6 6h10v2H6zM0 11h4v3H0zM6 11h10v2H6z',
  auto: 'M5 0h6v1H5zM3 1h10v1H3zM2 2h3v1H2zM11 2h3v1H11zM1 3h3v1H1zM12 3h1v1H12zM14 3h1v1H14zM1 4h2v1H1zM13 4h2v1H13zM0 5h2v2H0zM6 5h3v1H6zM12 5h4v1H12zM5 6h5v4H5zM11 6h5v1H11zM0 7h1v1H0zM13 7h2v1H13zM2 8h2v1H2zM14 8h2v1H14zM0 9h4v1H0zM13 9h3v1H13zM1 10h3v1H1zM6 10h3v1H6zM13 10h2v2H13zM1 11h2v1H1zM1 12h3v1H1zM12 12h3v1H12zM2 13h3v1H2zM11 13h3v1H11zM3 14h10v1H3zM5 15h6v1H5z',
  manual: 'M6 0h2v6H6zM10 1h2v5H10zM3 2h2v5H3zM13 3h2v3H13zM6 6h7v1H6zM14 6h1v1H14zM3 7h12v3H3zM0 8h2v2H0zM0 10h14v1H0zM1 11h13v1H1zM2 12h12v1H2zM3 13h10v1H3zM4 14h8v2H4z',
  rebuild: 'M9 1h4v4H9zM2 5h4v9H2zM8 6h7v2H8zM8 8h2v1H8zM11 8h2v1H11zM14 8h1v1H14zM8 9h7v1H8zM8 10h2v1H8zM11 10h2v1H11zM14 10h1v1H14zM8 11h7v1H8zM8 12h2v1H8zM11 12h2v1H11zM14 12h1v1H14zM8 13h7v1H8zM0 14h16v2H0z',
  high: 'M7 0h2v1H7zM6 1h4v1H6zM5 2h6v1H5zM4 3h3v1H4zM9 3h3v1H9zM3 4h3v1H3zM10 4h3v1H10zM7 6h2v1H7zM6 7h4v1H6zM5 8h6v1H5zM4 9h3v1H4zM9 9h3v1H9zM3 10h3v1H3zM10 10h3v1H10zM0 13h16v2H0z',
  front: 'M5 1h6v1H5zM4 2h8v1H4zM4 3h2v4H4zM10 3h2v4H10zM7 4h2v2H7zM1 7h14v1H1zM0 8h16v1H0zM0 9h4v1H0zM12 9h4v1H12zM0 10h2v1H0zM3 10h10v1H3zM14 10h2v1H14zM0 11h4v1H0zM12 11h4v1H12zM0 12h2v1H0zM3 12h1v1H3zM12 12h1v1H12zM14 12h2v1H14zM0 13h4v1H0zM12 13h4v1H12z',
  gunner: 'M2 1h12v1H2zM1 2h14v1H1zM0 3h3v1H0zM13 3h3v1H13zM0 4h2v8H0zM7 4h2v2H7zM14 4h2v8H14zM4 7h3v2H4zM9 7h3v2H9zM7 10h2v3H7zM0 12h3v1H0zM13 12h3v1H13zM1 13h14v1H1zM2 14h12v1H2z',
  route: 'M12 0h4v4H12zM13 4h2v2H13zM6 6h9v1H6zM6 7h8v1H6zM6 8h2v3H6zM2 11h6v1H2zM1 12h6v1H1zM0 13h4v3H0z',
  map: 'M1 1h4v1H1zM10 1h4v1H10zM0 2h8v1H0zM9 2h7v1H9zM0 3h2v8H0zM4 3h12v1H4zM4 4h4v7H4zM10 4h2v7H10zM14 4h2v8H14zM0 11h12v1H0zM0 12h7v1H0zM8 12h8v1H8zM2 13h4v1H2zM11 13h4v1H11z',
  sound: 'M7 0h2v1H7zM6 1h3v1H6zM12 1h2v1H12zM5 2h4v1H5zM13 2h2v1H13zM4 3h5v1H4zM10 3h1v1H10zM14 3h2v9H14zM0 4h9v7H0zM10 4h2v1H10zM11 5h2v5H11zM10 10h2v1H10zM4 11h5v1H4zM10 11h1v1H10zM5 12h4v1H5zM13 12h2v1H13zM6 13h3v1H6zM12 13h2v1H12zM7 14h2v1H7z',
  armory: 'M7 0h2v1H7zM5 1h6v1H5zM3 2h4v1H3zM9 2h4v1H9zM1 3h4v1H1zM11 3h4v1H11zM0 4h3v1H0zM13 4h3v1H13zM0 5h2v9H0zM14 5h2v2H14zM5 6h4v1H5zM5 7h9v1H5zM15 7h1v1H15zM5 8h4v1H5zM14 8h2v6H14zM3 9h10v1H3zM3 10h1v1H3zM5 10h1v1H5zM7 10h2v1H7zM10 10h1v1H10zM12 10h1v1H12zM3 11h10v1H3zM0 14h16v1H0z',
  // 수동 전술 지정 타격. 이름은 breach.js 의 strikes 와 같다.
  escortDeploy: 'M6 0h4v1H6zM5 1h6v1H5zM3 2h10v1H3zM2 3h4v1H2zM7 3h2v5H7zM10 3h4v1H10zM1 4h3v1H1zM12 4h3v1H12zM1 5h1v1H1zM3 5h1v1H3zM12 5h1v1H12zM14 5h1v1H14zM2 6h1v1H2zM4 6h1v1H4zM11 6h1v1H11zM13 6h1v1H13zM3 7h1v1H3zM5 7h1v1H5zM10 7h1v1H10zM12 7h1v1H12zM5 9h6v1H5zM5 10h11v1H5zM5 11h6v1H5zM1 12h14v1H1zM0 13h16v1H0zM0 14h2v1H0zM3 14h2v1H3zM6 14h2v1H6zM9 14h2v1H9zM12 14h1v1H12zM14 14h2v1H14zM1 15h14v1H1z',
  iffSpoof: 'M9 1h2v1H9zM9 2h4v1H9zM0 3h13v1H0zM0 4h15v2H0zM0 6h13v1H0zM9 7h4v1H9zM9 8h2v1H9zM5 9h2v1H5zM3 10h4v1H3zM2 11h13v1H2zM0 12h16v2H0zM2 14h13v1H2zM3 15h4v1H3z',
  cruiseSalvo: 'M0 0h4v2H0zM12 0h4v2H12zM1 2h2v6H1zM5 2h6v2H5zM13 2h2v6H13zM7 4h2v8H7zM1 10h1v1H1zM14 10h1v1H14zM0 11h3v1H0zM13 11h3v1H13zM6 13h4v1H6zM1 14h14v1H1zM0 15h16v1H0z',
  rodsFromGod: 'M7 0h2v10H7zM6 10h4v1H6zM1 11h1v1H1zM7 11h2v1H7zM14 11h1v1H14zM2 12h2v1H2zM6 12h4v1H6zM12 12h2v1H12zM0 13h1v1H0zM4 13h8v1H4zM15 13h1v1H15zM1 14h2v1H1zM13 14h2v1H13zM3 15h10v1H3z',
  // 쓸 수 없는 단추 위의 빗금
  off: 'M0 0h2v1H0zM0 1h3v1H0zM1 2h3v1H1zM2 3h3v1H2zM3 4h3v1H3zM4 5h3v1H4zM5 6h3v1H5zM6 7h3v1H6zM7 8h3v1H7zM8 9h3v1H8zM9 10h3v1H9zM10 11h3v1H10zM11 12h3v1H11zM12 13h3v1H12zM13 14h3v1H13zM14 15h2v1H14z',
};
export const iconNames = Object.keys(drawings);

/** 문서에 한 번만 넣는 그림 모음. 단추는 `icon()` 으로 이것을 가리킨다. */
export function openIcons() {
  if (document.getElementById('battle-icons')) return;
  const sheet = document.createElement('div');
  sheet.id = 'battle-icons';
  sheet.hidden = true;
  sheet.innerHTML = '<svg aria-hidden="true">' + iconNames.map(name => `<symbol id="bi-${name}" viewBox="0 0 16 16"><path fill="currentColor" d="${drawings[name]}"/></symbol>`).join('') + '</svg>';
  document.body.append(sheet);
}
export const iconRef = name => '#bi-' + name;
/** 이름은 단추의 aria-label 이 맡고 그림은 읽지 않는다. */
export const icon = (name, more = '') => `<svg class="battle-icon${more && ' ' + more}" aria-hidden="true"><use href="${iconRef(name)}"/></svg>`;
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
