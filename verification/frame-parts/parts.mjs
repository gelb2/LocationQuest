// 정본: [프레임 최적화의 차례](../../design/RENDERING-STRATEGY-CANON.md#프레임-최적화의-차례)
/** 한 장 시간을 나누는 항목. 1~8은 사용자가 준 차례와 이름(2026-12-27)이고, 9~13은 적과 폭발이 없어도 드는 바탕이다. */
export const parts = [
  { id: 'shadow', name: '그림자 패스', files: /^game-map\/src\/(battle\/shadow|world-real\/shadow-|illustration\/pixel-shadows)/ },
  { id: 'film', name: '후처리·안개·반사·화면 다듬기', files: /^game-map\/src\/world-real\/(film|atmosphere|object-reflections|material-mirror|environment-light|depth-target|lamp-glow|lighting)\.js$/ },
  { id: 'occlusion', name: '건물 가림 점묘·오클루전', files: /^game-map\/src\/world-real\/(occlusion|cut-away|contact-)/ },
  { id: 'gun-camera', name: '건카메라 보조 렌더', files: /^game-map\/src\/battle\/gun-camera/ },
  { id: 'enemies', name: '적 유닛 그리기 + AI·길찾기', files: /^(game-map\/src\/battle\/(units|unit-|roads|foes|enem)|game-mode\/src\/enemies\/)/ },
  { id: 'effects', name: '폭발·불길·먼지·잔해', files: /^(game-map\/src\/battle\/(flames|dust|crumble|batch|smoke|cracks|rod|salvo-|ruin-rubble|flak|sprites|ford-|gun-signal|ink|contact-shades)|game-mode\/src\/effects\/)/ },
  { id: 'escort', name: '호위전차', files: /^(game-map\/src\/battle\/escort|game-mode\/src\/escort\/)/ },
  { id: 'hud', name: 'HUD·DOM 갱신', files: /^(game-map\/src\/battle\/([\w-]*hud|argos\/)|game-mode\/src\/ui\/)/ },
  { id: 'walls', name: '건물 벽과 지붕', files: /^game-map\/src\/(world-real\/(factory\/|facade-|building|tile-building|roof-|residential-roofs|far-light|far-box|civic|old-town|[\w-]*landmarks|hanok|namsan-|shop-interior|same-paint|part-spans|parts\.)|battle\/(ruin|cut|merge|models|fallen-))/ },
  { id: 'ground', name: '땅과 도로, 다리', files: /^game-map\/src\/world-real\/(terrain-|ground-|grounds|road|surface-|street-surface|plan-|far-ground|far-light|relief|bridge|viaduct|footbridges|route-line|part-spans)/ },
  { id: 'water', name: '물과 물의 거울', files: /^game-map\/src\/world-real\/(water|river|shore|mirror-|tile-water|far-han)/ },
  { id: 'props', name: '나무와 거리 소품', files: /^game-map\/src\/world-real\/(tree|vegetation|tile-woods|scenery|street-|facade-props|roof-props|parked-cars|signs|thin-parts|people|walkers|traffic|car-|bus-|birds|greenhouses)|^game-map\/src\/battle\/felled-trees/ },
  { id: 'far', name: '하늘과 먼 배경', files: /^game-map\/src\/world-real\/(sky|far-|weather|flight-display)/ },
];
/** 사용자가 여러 항목을 한꺼번에 고치라고 지시한 묶음. 커밋 하나에 항목 하나인 것은 그대로이고, `items` 밖의 항목은 지나가지 못한다. 묶음이 develop에 들어가면 `open` 을 false로 바꾼다.
 * `files` 가 있으면 그리는 코드 가운데 그 파일만 고칠 수 있다. 함께 쓰는 코드와 항목이 없는 파일도 지나가지 못한다. */
export const orders = {
  'draw-rules': { open: true, at: '2026-12-28', items: ['shadow', 'occlusion', 'enemies', 'effects', 'escort', 'walls', 'ground', 'water', 'props', 'far'],
    said: ['임포스터 lod 컬링 - 오브젝트 한 개라도 적용 안되어 있어면 컴파일 단계에서 탈락시켜', '컬링 임포스터 오큘류전 컬링 정책 제대로 짜서 안티그래비티한테 리뷰 받고 만들어'] },
  // "이번 작업에서 object-reflections.js 한 파일만 허용할까요?"라는 물음에 사용자가 답한 것이다.
  glint: { open: false, at: '2026-12-28', items: ['film'], files: ['game-map/src/world-real/object-reflections.js'], said: ['이 파일만 허용'] },
};
/** 모든 항목이 함께 쓰는 코드. 어느 항목을 고칠 때든 만지되, 고치면 규칙 줄을 적는다. */
export const common = /^(game-map\/src\/(world-real\/(tile-(world|stream|warm|weave|resources|view|sight)|lod|materials|mesh-utils|static-cache|detail-range|draw-|frame-|program-ready|picture-size|print-sheet)|battle\/(index|scene|field|sight-pool)\.js|webgl-resources|gpu-arrays|surfaces)|game-mode\/src\/(tank|compat)\/)/;
/** 게임 화면을 그리거나 움직이는 코드. 시험, 글, 치트 폴더는 아니다. */
export const drawing = file => /^game-(map|mode)\/src\/.*\.(js|mjs|glsl|css)$/.test(file) && !/\.test\.|\/cheat\/|\/shared\/copy\//.test(file);
export const owners = file => parts.filter(part => part.files.test(file)).map(part => part.id);
