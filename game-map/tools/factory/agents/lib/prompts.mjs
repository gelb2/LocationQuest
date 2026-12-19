// 지시문. 프로그램이 문서 본문과 그 명소의 장부·대조표를 이어 붙여 표준 입력으로 준다(설계 10.4).
// 판정 지시문에는 만든 쪽의 설명을 넣지 않는다.
import { loadDocs, renderDocs, docRefs } from './docs.mjs';
import { ledgerText } from './ledger.mjs';

/** 부위 표(설계 1.7의 열한 부위)를 그 명소의 면별 자료에 맞춘 글자로. 자료가 있는 면의 부위는 사진과 맞아야 한다. */
export const PART_NAMES = ['기단', '1층', '벽 몸통', '창틀', '문과 차양', '처마와 파라펫', '지붕', '옥상 설비', '간판', '배관과 실외기', '특징 부위'];
export function partsTable(faces) {
  const have = new Set(faces);
  return PART_NAMES.map(part => ({ part, 자료: { 기단: ['front'], '1층': ['front', 'entrance'], '벽 몸통': ['front', 'left', 'right', 'rear'], 창틀: ['front', 'left', 'right', 'rear'], '문과 차양': ['entrance'], '처마와 파라펫': ['roof', 'front'], 지붕: ['roof'], '옥상 설비': ['roof'], 간판: ['front', 'entrance'], '배관과 실외기': ['rear', 'left', 'right'], '특징 부위': ['feature'] }[part].filter(face => have.has(face)) }));
}

const j = value => JSON.stringify(value, null, 1);

function head(role, rules) {
  return `${role}\n\n${rules.map(line => `- ${line}`).join('\n')}`;
}

/** 설정 만들기·모형 만들기 공통의 대상 설명. */
function subjectBlock({ landmark, facts, auto, photos, ledger, faces, feedback, previous, existing, walls, noPhotoFaces }) {
  const lines = [
    `## 이번 명소\n${j({ id: landmark.id, name: landmark.name, names: landmark.names, kind: landmark.kind, zone: landmark.zone, lat: landmark.lat, lon: landmark.lon, keys: landmark.keys, class: landmark.class })}`,
    `## 건물 장부(설계 21절: 자료마다 읽은 값과 쓴 곳 또는 안 쓴 근거. 빈칸이 있으면 이 지시문은 만들어지지 않는다)\n${ledgerText(ledger)}`,
    `## 대조표 항목(설계 1.3)\n${j(facts)}`,
    `## 지금 자동 규칙이 정한 설정(설계 1.6)\n${j(auto)}`,
    `## 건물 윤곽의 벽(지도 근거)\n벽 번호는 설정의 entrance.wall과 같다. facesBearing은 그 벽이 바깥으로 향하는 방위(북 0, 동 90, 남 180)다. 사진에 보이는 면이 어느 벽인지 이 표와 맞춰 보고, 그 벽의 facesBearing을 카메라 bearing과 facade.front에, 그 벽 번호를 entrance.wall에 쓴다.\n${j(walls ?? [])}`,
    `## 부위 표(설계 7.1·1.7의 열한 부위와 그 부위를 보여 주는 면의 자료)\n${j(partsTable(faces))}`,
    `## 사진이 없는 면\n${j(noPhotoFaces ?? [])}\n이 면은 사진 없음으로 적고, 같은 건물의 보이는 면과 장부(대장 구조·층수, 지붕은 항공 사진에서 읽은 값)로 정한다.`,
    `## 사진\n작업 폴더의 파일을 Read로 열어 본다. 사진마다 면과 카메라가 있으면 아래에 적혀 있다.\n${j(photos.map(p => ({ id: p.id, file: p.file, faces: p.faces, title: p.title, credit: p.credit, takenOn: p.takenOn, camera: p.camera })))}`,
  ];
  if (existing) lines.push(`## 기존 모형 점검 결과(설계 22절)\n${j(existing)}`);
  if (previous) lines.push(`## 지난번에 낸 설정(판정 결과 틀린 항목이 있다)\n${j(previous)}`);
  if (feedback?.length) lines.push(`## 지난 판정에서 틀린 항목과 바꿀 곳(이 항목을 반영해 다시 만든다)\n${j(feedback)}`);
  return lines.join('\n\n');
}

export function makeSettingsPrompt(config, input) {
  const docs = loadDocs([...config.docs.env, ...config.docs.threejs5, ...config.docs.build, ...config.docs.settingsForm]);
  const text = [
    head('너는 서울 명소 한 곳의 건물 설정(JSON)을 만드는 제작자다. 자료는 이 지시문과 작업 폴더의 사진뿐이다.', [
      '출력은 형식이 정해진 JSON 하나다. 설정은 설계 1.6의 항목과 범위를 지키고, 정의에 없는 항목과 범위 밖의 값은 쓰지 않는다. 외벽은 5.1의 50종 가운데 고르고 색·창·간격·입구·지붕·간판을 사진과 대조표에 맞춘다.',
      '사진에 보이는 것과 장부의 값을 근거로 한다. 사진마다 그 사진을 찍은 자리를 지도에서 같게 놓는 카메라 값(bearing은 건물에서 카메라 쪽 방위, away와 middleAway는 건물 중심에서의 거리 m, eye는 눈높이, aim은 겨누는 높이 m, fov는 세로 화각)을 낸다.',
      '쓴 자료와 안 쓴 자료를 각각 `used`와 `unused`에 적는다. 안 쓴 이유에는 읽은 값과 비교한 다른 자료의 값을 넣는다.',
      '설정으로 낼 수 없는 특징 부위(첨탑, 장미창 등)는 설정으로 가장 가까운 항목(`roof.shape`, `trims`, `signs` 등)에 옮기고 남는 차이는 다음 판정에서 고친다.',
      '다른 답이나 설명 글을 붙이지 않는다.',
    ]),
    renderDocs(docs),
    subjectBlock(input),
  ].join('\n\n');
  return { text, docs: docRefs(docs) };
}

export function makeModelPrompt(config, input) {
  const docs = loadDocs([...config.docs.env, ...config.docs.threejs5, ...config.docs.threejs3, ...config.docs.build, ...config.docs.settingsForm, ...config.docs.modelForm, ...(input.model2 ? config.docs.modelTools : [])]);
  const text = [
    head('너는 서울 명소 한 곳의 부품 모형(JSON)을 만드는 제작자다. 설정만으로 나오지 않는 특징 부위를 부품으로 만든다.', [
      '출력은 형식이 정해진 JSON 하나다. 모형은 설계 1.7의 형식과 10.5의 검사를 지킨다: ops 4,000개 이하, 삼각형 60,000개 이하, 본체는 실제 윤곽을 쓰는 wall·envelope·tower·loft 가운데 하나 이상, 부위 표의 모든 줄이 ops를 가리키고 모든 ops가 부위 표에 든다. 움직임 항목은 없다.',
      '`ops.json`의 이름과 인자 범위만 쓴다. 상자나 원기둥으로 윤곽을 대신하지 않는다.',
      '모형은 다음 순서로 만든다. ① 사진마다 보이는 부위를 적는다(table의 basis에 사진 번호). ② 윤곽 벽 목록의 폭(lengthM)과 층수로 자를 만들고, 사진에서 부위의 크기를 그 자에 대어 미터로 잰다(쌍탑, 첨탑, 장미창, 부벽, 계단 같은 특징 부위도 폭·높이·깊이를 표 size에 쓴다). ③ 부위마다 메쉬(ops)를 만든다. ④ 지난 회차가 있으면 작업 폴더의 previous/compare.jpg(사진 위에 우리 화면을 반투명으로 겹친 그림)에서 어긋난 부위를 찾고 그 부위의 치수와 위치만 고친다. 맞는 부위는 그대로 둔다. 어긋난 부위의 이름과 고친 치수를 used의 how에 적는다.',
      input.model2 ? '출력은 model(1.7 부품 모형), outlines(모형 바닥 윤곽 [[ [x, z], … ]]), year, use, shots(사진마다 이름·사진 id·찍을 높이 h·처음 카메라 start·카메라를 푸는 점 points), used, unused다. 모형 좌표는 정면 아래가 원점, x는 정면을 볼 때 오른쪽, y는 위, z는 정면 바깥쪽이다. 점의 화소 좌표는 작업 폴더의 `photos/<id>-grid.jpg`(원본 화소 눈금: 노란 세로선과 하늘색 가로선이 100화소마다, 숫자는 원본 화소)에서 읽는다. 눈금 그림도 Read로 열어 본다. points는 문서 `models/README.md`의 규칙(사진마다 10~14개, 모서리끼리 만나는 점, 깊이가 다른 두 면에서 3개 이상씩, 화소는 원본 크기)을 따른다. 도구가 solve.py로 카메라를 풀고 독립 장면에서 사진과 같은 화각으로 찍어 사진과 겹친 그림(previous/compare.jpg)을 준다. 어긋난 부위만 고친다.' : '사진마다 카메라 값을 낸다.',
      '쓴 자료와 안 쓴 자료를 적는다.',
      '다른 답이나 설명 글을 붙이지 않는다.',
    ]),
    renderDocs(docs),
    subjectBlock(input),
  ].join('\n\n');
  return { text, docs: docRefs(docs) };
}

export function judgePrompt(config, { landmark, facts, images, photos, against = 'photo', floor = '' }) {
  const docs = loadDocs(config.docs.judge);
  const text = [
    head('너는 건물 모습을 판정하는 심사자다. 만든 쪽의 설명은 받지 않았고, 사진과 우리 지도 화면만 비교한다. 같은 건물인지부터 본다.', [
      '출력은 형식이 정해진 JSON 하나다. 항목마다 사진에서 본 것(photo)과 우리 화면에서 본 것(ours)을 한 문장씩 적고, 틀리면 설정에서 무엇을 어떻게 바꿀지(change)를 구체적으로 적는다. 맞으면 change는 빈 글자다.',
      '항목 id는 audit의 rubric.json 아홉 개(identity form proportion windows materials ground roof signs surroundings)와 `direction`(우리 화면이 사진과 같은 방위·같은 화각인지) 열 개다. 항목마다 rubric의 pass·fail 정의로 판정한다. `identity`는 사진 속 건물이 이 명소인지 간판·주소·길 모양·옆 건물 가운데 둘 이상을 근거로 적고(sameBuilding.cues), 사진이 옆 건물이면 ok는 false다. `sameBuilding.sightFirst`는 사진의 시선이 이 건물에 먼저 닿는지다.',
      '`materials` 항목은 7.4의 T8(무늬 크기, 이음매와 깊이, 때의 자리)을 함께 본다. 사진에 보이지 않는 면의 항목은 ok로 두고 photo에 `사진에 없음`이라고 적는다.',
      '모든 항목이 ok일 때만 verdict는 pass다. 한 항목이라도 틀리면 fail이다. 우리 화면이 사진보다 단순하거나 흐리면 틀린 것으로 센다. 서울 그래픽 하한(남산 디오라마 수준)에 못 미치면 `materials`를 틀린 것으로 센다.',
      '다른 답이나 설명 글을 붙이지 않는다.',
    ]),
    renderDocs(docs),
    `## 대상\n${j({ id: landmark.id, name: landmark.name, kind: landmark.kind, lat: landmark.lat, lon: landmark.lon, against })}`,
    floor,
    `## 대조표 항목(설계 1.3)\n${j(facts)}`,
    `## 사진 정보\n${j(photos)}`,
    `## 비교 그림\n작업 폴더의 파일을 Read로 열어 본다.\n${j(images)}`,
  ].join('\n\n');
  return { text, docs: docRefs(docs) };
}

/** 찾기 역할(설계 10.3의 4·5·6·7단계). 도구는 WebSearch와 WebFetch뿐이다. */
export function findPrompt(config, { landmark, facts, faces, searched, rejected = [], neighbors = [] }) {
  const docs = loadDocs(config.docs.find);
  const text = [
    head('너는 서울 명소 한 곳의 실물 사진을 찾는 조사자다. 쓸 수 있는 도구는 웹 검색과 웹 읽기뿐이다.', [
      '찾을 것은 이 건물을 찍은 사진의 직접 주소(JPG·PNG·WebP 파일 주소, 한 장 20MB 이하)다. 사진마다 그 사진이 실린 쪽 주소, 찍은 사람이나 출처, 라이선스나 이용 조건, 찍은 때를 적는다. 모르면 takenOn은 null.',
      '검색어는 한국어 이름, 영어 이름, 옛 이름, 주소, 설계자 순서로 쓰고 쓴 검색어와 본 결과 수와 본 주소를 searches에 단계(4 설계사무소·건축 매체, 5 공개 사진, 6 거리·항공 사진, 7 드론·답사 영상)와 면마다 적는다. 사진이 없으면 result는 none, 호출이 막히거나 오류면 blocked와 오류 문장.',
      '같은 이름의 다른 건물, 이 건물이 아닌 사진, 지은 해보다 앞선 사진은 적지 않는다. 사진이 옆 건물이 아닌지는 간판·주소·길 모양·옆 건물로 확인할 수 있는 것만 적는다.',
      '찾은 사진에는 이 건물의 어느 면이 보이는지 faces(front left right rear roof entrance feature)를 적는다.',
      '받은 사진은 다른 호출이 열어 보고 간판·주소·길 모양·옆 건물 가운데 둘 이상을 읽어 낼 수 있는 것만 쓴다. 건물 이름이 적힌 간판·표지석·안내판이나 도로명 주소 표지가 찍혔거나, 아래 지도 근거의 옆 건물이 함께 찍혀 있고 이 건물이 사진 가운데에 오는 사진을 우선한다.',
      '정면 사진이 아직 없는 명소는 4단계에서 멈추지 않는다. 시설의 공식 누리집, 설계사무소·건축 잡지·건축상 소개, 구청·학교·병원 소식과 보도 자료, 블로그, 지도 서비스의 거리 사진 순으로 내려가며 단계마다 쓴 검색어와 본 주소를 searches에 적는다. 값이 없다는 것은 오류 없이 끝까지 본 뒤에만 쓴다.',
      '다른 답이나 설명 글을 붙이지 않는다.',
    ]),
    renderDocs(docs),
    `## 이번 명소\n${j({ id: landmark.id, name: landmark.name, names: landmark.names, kind: landmark.kind, zone: landmark.zone, lat: landmark.lat, lon: landmark.lon, class: landmark.class })}`,
    `## 지도 근거: 둘레의 이름 있는 큰 건물(방위는 이 건물에서 본 쪽)\n${j(neighbors)}`,
    `## 이미 받았지만 쓰이지 않은 사진과 그 이유(같은 사진을 다시 적지 않는다)\n${j(rejected)}`,
    `## 대조표 항목(이름, 주소, 층수, 준공)\n${j({ name: facts.name, address: facts.address, floors: facts.floors?.use, approved: facts.approved?.use, use: facts.use?.use, id: facts.id })}`,
    `## 아직 자료가 없는 면\n${j(faces)}`,
    `## 이미 찾아 본 기록(같은 검색어를 되풀이하지 않는다)\n${j(searched)}`,
  ].join('\n\n');
  return { text, docs: docRefs(docs) };
}

/** 받은 사진 한 장이 이 명소 건물인지 열어 보는 호출. 사진 하나와 명소 정보만 준다. */
export function photoCheckPrompt(config, { landmark, facts, photo, photos, neighbors = [] }) {
  const docs = loadDocs(config.docs.photoCheck);
  const text = [
    head('너는 사진 속 건물이 지정한 명소 건물인지 확인하는 심사자다.', [
      photos ? '작업 폴더의 photo-1.jpg, photo-2.jpg …를 모두 Read로 열어 본다. 사진마다 checks에 한 줄씩(file은 파일 이름) 적는다. 사진끼리 서로 영향을 주지 않는다.' : '작업 폴더의 사진 파일을 Read로 열어 본다.',
      '같은 건물이면 ok는 true이고, 그 근거를 간판·주소·길 모양·옆 건물 가운데 둘 이상 cues에 적고 seen에 사진에서 읽은 것(간판 글자, 주소 표지, 길과 옆 건물의 모양)을 적는다. 둘을 대지 못하면 ok는 false다.',
      '`주소` 근거는 두 가지다. 사진 속에 읽히는 주소·도로명 표지, 또는 사진 정보의 제목·설명이 이 건물의 이름을 적고 있어 사진 속 모양과 맞는 경우(출처 쪽의 이름 표기). 후자는 한 번만 센다.',
      '사진 속 옆 건물과 길은 아래 지도 근거(둘레의 이름 있는 건물과 이 건물에서 본 방위·거리, 이 건물의 면적·층수)와 맞춰 본다. 지도 근거와 사진에서 읽은 것이 서로 맞을 때만 그 근거를 cues에 넣는다.',
      'sightFirst는 사진 가운데로 시선을 보냈을 때 이 건물이 옆 건물보다 먼저 보이는지다.',
      'faces에는 사진에 보이는 이 건물의 면을 적고, bearing에는 건물에서 카메라 쪽 방위를 적는다(모르면 -1).',
      '다른 답이나 설명 글을 붙이지 않는다.',
    ]),
    renderDocs(docs),
    `## 명소\n${j({ id: landmark.id, name: landmark.name, names: landmark.names, kind: landmark.kind, lat: landmark.lat, lon: landmark.lon })}`,
    `## 대조표 항목\n${j({ name: facts.name, address: facts.address, floors: facts.floors?.use, approved: facts.approved?.use, use: facts.use?.use })}`,
    `## 지도 근거: 둘레 400m 안의 이름 있는 큰 건물(바닥 250㎡ 이상)\n${j(neighbors)}`,
    `## 사진 정보\n${j(photos ?? photo)}`,
  ].join('\n\n');
  return { text, docs: docRefs(docs) };
}

/** 세 번 반려된 자료를 열어 보고 어느 항목에 어떻게 쓸지 정한다(설계 21.1: 안 쓰는 이유는 `참고할 데이터 없음` 하나뿐이라 쓸 자리를 정해 담당 모듈에 돌려준다). */
export function assignPrompt(config, { orders, registry, samples }) {
  const docs = loadDocs(config.docs.assign);
  const text = [
    head('너는 서울 자료 읽기 담당이다. 이 자료는 안 쓰겠다는 근거가 세 번 반려됐다. 자료를 열어 보고 건물의 어느 항목에 어떻게 쓸지 정해 담당 모듈에 돌려줄 작업 지시를 만든다.', [
      '작업 폴더의 `sample-<번호>.txt`는 그 자료의 앞부분(글자 자료만)이다. Read로 열어 열 이름과 값을 본다. 등록부의 자료 설명과 사용 자리(uses)도 함께 본다.',
      '항목은 윤곽, 층수, 높이, 지붕, 용도, 구조, 준공, 이름, 출입구, 1층, 외벽이다. 자료의 어느 열(field)이 어느 항목(item)에 어떻게(how) 들어가고 담당 모듈의 어느 자리(where: 대조표 `seen`, 층 파일, 설정 등)에 쓰는지 uses에 적는다.',
      '`instruction`에는 담당 모듈이 그대로 따를 수 있는 한 문단의 작업 지시를 쓴다. `seen`에는 자료를 열어 읽은 값 두세 개를 적는다.',
      '자료를 열어도 읽을 값이 없으면 uses를 빈 배열로 두고 seen에 연 파일과 센 방법을 적는다.',
      '다른 답이나 설명 글을 붙이지 않는다.',
    ]),
    renderDocs(docs),
    `## 반려된 자료(작업 지시)\n${j(orders)}`,
    `## 등록부의 자료 설명\n${j(registry)}`,
    `## 열어 둔 앞부분\n${j(samples)}`,
  ].join('\n\n');
  return { text, docs: docRefs(docs) };
}

/** 값이 빈 건물의 사진 주소를 찾는다(9단계 공개·항공 사진, 10단계 거리 사진). 글 설명에서 바로 읽은 값은 textFound에 적는다. 사진은 프로그램이 받아 다음 호출이 Read로 연다. */
export function emptyFindPrompt(config, { step, zone, buildings }) {
  const docs = loadDocs(config.docs.empty);
  const where = step === 9 ? '공개 사진과 항공 사진(위성 사진, 시설·학교·병원 누리집의 전경 사진, 위키미디어 공용, 보도 사진)' : '거리 사진(지도 서비스의 거리 사진, 공개 거리 사진, 보도·블로그의 외관 사진)';
  const text = [
    head(`너는 서울 건물의 빈 값을 읽을 사진을 찾는 조사자다. 쓸 수 있는 도구는 웹 검색과 웹 읽기뿐이다. 찾는 곳: ${where}.`, [
      `구역은 ${zone}, 단계는 ${step}다. 건물마다 그 건물이 찍힌 사진의 직접 주소(JPG·PNG·WebP 파일 주소, 20MB 이하)를 최대 3개, 실린 쪽 주소와 제목과 함께 photos에 적는다. 사진은 프로그램이 받아서 다음 호출이 열어 보고 값을 읽는다.`,
      '그 건물인지는 이름·주소·옆 건물로 확인되는 것만 적는다. 중심 좌표(EPSG:5186, [동, 북] 미터)와 이름, 주소, `look`(어느 벽 앞에서 볼지)을 단서로 쓴다.',
      '사진이 실린 쪽의 글에 빈 항목 값(층수, 높이, 지붕, 구조, 준공, 이름)이 직접 적혀 있으면 textFound에 값과 근거 한 문장을 적는다. 어림하거나 계산한 값은 적지 않는다.',
      '찾지 못한 건물은 photos를 빈 배열로 둔다. 큰 건물부터 적혀 있다.',
      '다른 답이나 설명 글을 붙이지 않는다.',
    ]),
    renderDocs(docs),
    `## 건물 ${buildings.length}채\n${j(buildings)}`,
  ].join('\n\n');
  return { text, docs: docRefs(docs) };
}

/** 받은 사진을 Read로 열어 빈 항목 값을 읽는다. */
export function emptyReadPrompt(config, { step, zone, buildings, files }) {
  const docs = loadDocs(config.docs.empty);
  const text = [
    head(`너는 사진에서 서울 건물의 빈 값을 읽는 판독자다. 작업 폴더의 사진 파일을 Read로 열어 본다.`, [
      `구역은 ${zone}, 단계는 ${step}다. 사진 목록(files)의 each 파일은 어느 건물(key)의 사진인지 적혀 있다. 건물마다 빈 항목(items)의 값을 사진에서 읽어 found에 적는다. value는 숫자나 글자 하나이고 evidence에는 읽은 근거(센 층 수, 지붕 모양, 간판 글자 등)와 파일 이름을 적는다.`,
      '층수는 창 줄이나 층 구분을 세어 정수로, 높이는 층수와 사람·차와의 비교가 아니라 사진에서 잰 근거가 있을 때만 적는다. 지붕은 flat·gable·hip·shed·vault·dome·mansard·pyramid·hanok 가운데 하나, 구조는 벽돌구조·철근콘크리트구조 같은 글자, 이름은 간판이나 안내판에 읽히는 글자다.',
      '사진 속 건물이 이 건물인지 의심스러우면 읽지 않고 notFound에 적는다. 사진에서 읽지 못한 항목도 notFound에 이유를 적는다. 계산으로 어림한 값은 적지 않는다.',
      '다른 답이나 설명 글을 붙이지 않는다.',
    ]),
    renderDocs(docs),
    `## 건물과 빈 항목\n${j(buildings)}`,
    `## 사진 파일\n${j(files)}`,
  ].join('\n\n');
  return { text, docs: docRefs(docs) };
}
