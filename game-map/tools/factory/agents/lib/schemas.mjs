// 역할마다 claude -p의 --json-schema에 주는 출력 형식.
const str = { type: 'string' }, num = { type: 'number' };

export const CAMERA = {
  type: 'object', additionalProperties: false,
  properties: { photo: str, bearing: num, away: num, middleAway: num, eye: num, aim: num, fov: num },
  required: ['photo', 'bearing', 'away', 'middleAway', 'eye', 'aim', 'fov'],
};

export const MAKE_SETTINGS = {
  type: 'object', additionalProperties: false,
  properties: {
    settings: { type: 'object', description: '설계 1.6의 건물 설정. v:1을 포함한다.' },
    cameras: { type: 'array', items: CAMERA, description: '사진마다 그 사진을 찍은 자리를 지도에서 같게 놓는 카메라 값' },
    used: { type: 'array', items: { type: 'object', additionalProperties: false, properties: { source: str, how: str }, required: ['source', 'how'] } },
    unused: { type: 'array', items: { type: 'object', additionalProperties: false, properties: { source: str, reason: str }, required: ['source', 'reason'] } },
  },
  required: ['settings', 'cameras', 'used', 'unused'],
};

export const MAKE_MODEL = {
  type: 'object', additionalProperties: false,
  properties: {
    model: { type: 'object', description: '설계 1.7의 부품 모형(v, name, facing, floors, heightM, table, ops)' },
    settings: { type: 'object', description: '설계 1.6 설정. model.id가 parts:<해시>인 껍데기는 프로그램이 채운다. 나머지 항목만 쓴다.' },
    cameras: { type: 'array', items: CAMERA },
    used: MAKE_SETTINGS.properties.used,
    unused: MAKE_SETTINGS.properties.unused,
  },
  required: ['model', 'cameras', 'used', 'unused'],
};

/** 검수(audit)의 rubric.json 아홉 항목 id(설계 21.6)와 사진과 같은 방향을 보는 항목 하나. */
export const RUBRIC_IDS = ['identity', 'form', 'proportion', 'windows', 'materials', 'ground', 'roof', 'signs', 'surroundings'];
export const JUDGE_ITEMS = [...RUBRIC_IDS, 'direction'];

export const JUDGE = {
  type: 'object', additionalProperties: false,
  properties: {
    verdict: { type: 'string', enum: ['pass', 'fail'] },
    sameBuilding: {
      type: 'object', additionalProperties: false,
      properties: { ok: { type: 'boolean' }, cues: { type: 'array', items: { type: 'string', enum: ['간판', '주소', '길 모양', '옆 건물'] } }, seen: str, sightFirst: { type: 'boolean' } },
      required: ['ok', 'cues', 'seen', 'sightFirst'],
    },
    items: {
      type: 'array',
      items: { type: 'object', additionalProperties: false, properties: { item: { type: 'string', enum: JUDGE_ITEMS }, ok: { type: 'boolean' }, photo: str, ours: str, change: str }, required: ['item', 'ok', 'photo', 'ours', 'change'] },
    },
  },
  required: ['verdict', 'sameBuilding', 'items'],
};

const strs = { type: 'array', items: { type: 'string' } };
export const FIND = {
  type: 'object', additionalProperties: false,
  properties: {
    searches: { type: 'array', items: { type: 'object', additionalProperties: false, properties: { step: { type: 'integer', enum: [4, 5, 6, 7] }, face: str, queries: strs, result: { type: 'string', enum: ['found', 'none', 'blocked'] }, results: { type: 'integer' }, urls: strs, error: { type: ['string', 'null'] } }, required: ['step', 'face', 'queries', 'result', 'results', 'urls', 'error'] } },
    photos: { type: 'array', items: { type: 'object', additionalProperties: false, properties: { step: { type: 'integer', enum: [4, 5, 6, 7] }, faces: strs, imageUrl: str, pageUrl: str, title: str, credit: str, takenOn: { type: ['string', 'null'] }, query: str }, required: ['step', 'faces', 'imageUrl', 'pageUrl', 'title', 'credit', 'takenOn', 'query'] } },
  },
  required: ['searches', 'photos'],
};

export const PHOTO_CHECK = {
  type: 'object', additionalProperties: false,
  properties: {
    ok: { type: 'boolean', description: '사진 속 건물이 이 명소 건물이다' },
    cues: { type: 'array', items: { type: 'string', enum: ['간판', '주소', '길 모양', '옆 건물'] } },
    seen: str,
    sightFirst: { type: 'boolean', description: '사진의 시선이 이 건물에 먼저 닿는다' },
    faces: { type: 'array', items: { type: 'string', enum: ['front', 'left', 'right', 'rear', 'roof', 'entrance', 'feature'] } },
    bearing: { type: 'number', description: '건물에서 카메라 쪽 방위(북 0, 동 90). 모르면 -1' },
  },
  required: ['ok', 'cues', 'seen', 'sightFirst', 'faces', 'bearing'],
};

/** 사진 여러 장을 한 호출에 확인한다(구역 하나에 쓰는 호출 수를 줄인다). 항목마다 file이 사진 파일 이름이다. */
export const PHOTO_CHECKS = {
  type: 'object', additionalProperties: false,
  properties: { checks: { type: 'array', items: { type: 'object', additionalProperties: false, properties: { file: str, ...PHOTO_CHECK.properties }, required: ['file', ...PHOTO_CHECK.required] } } },
  required: ['checks'],
};

export const ASSIGN = {
  type: 'object', additionalProperties: false,
  properties: { assignments: { type: 'array', items: { type: 'object', additionalProperties: false, properties: {
    source: str, reader: str,
    uses: { type: 'array', items: { type: 'object', additionalProperties: false, properties: { field: str, item: str, how: str, where: str }, required: ['field', 'item', 'how', 'where'] } },
    instruction: str, seen: str,
  }, required: ['source', 'reader', 'uses', 'instruction', 'seen'] } } },
  required: ['assignments'],
};

export const EMPTY = {
  type: 'object', additionalProperties: false,
  properties: {
    found: { type: 'array', items: { type: 'object', additionalProperties: false, properties: { key: str, item: str, value: { type: ['string', 'number', 'boolean', 'null'] }, step: { type: 'integer', enum: [9, 10] }, evidence: str }, required: ['key', 'item', 'value', 'step', 'evidence'] } },
    notFound: { type: 'array', items: { type: 'object', additionalProperties: false, properties: { key: str, item: str, tried: str }, required: ['key', 'item', 'tried'] } },
  },
  required: ['found', 'notFound'],
};

export const EMPTY_FIND = {
  type: 'object', additionalProperties: false,
  properties: { buildings: { type: 'array', items: { type: 'object', additionalProperties: false, properties: {
    key: str,
    photos: { type: 'array', items: { type: 'object', additionalProperties: false, properties: { imageUrl: str, pageUrl: str, title: str }, required: ['imageUrl', 'pageUrl', 'title'] } },
    textFound: { type: 'array', items: { type: 'object', additionalProperties: false, properties: { item: str, value: { type: ['string', 'number', 'boolean', 'null'] }, evidence: str }, required: ['item', 'value', 'evidence'] } },
  }, required: ['key', 'photos', 'textFound'] } } },
  required: ['buildings'],
};

/** 명소 모형 방식(models 담당): 모형 JSON, 윤곽, 사진마다 카메라를 푸는 점. */
export const MAKE_MODEL2 = {
  type: 'object', additionalProperties: false,
  properties: {
    model: { type: 'object', description: '설계 1.7 부품 모형(v, name, facing, floors, heightM, table, ops). 좌표는 정면 아래가 원점, x는 정면을 볼 때 오른쪽, y는 위, z는 정면 바깥쪽' },
    outlines: { type: 'array', items: { type: 'array', items: { type: 'array', items: { type: 'number' } } }, description: '모형 바닥 윤곽 [[ [x, z], … ]]' },
    year: { type: ['integer', 'null'] }, use: { type: ['string', 'null'] },
    shots: { type: 'array', items: { type: 'object', additionalProperties: false, properties: {
      name: str, photo: { type: 'string', description: '사진 목록의 id' }, h: num,
      start: { type: 'object', additionalProperties: false, properties: { eye: { type: 'array', items: num }, look: { type: 'array', items: num }, fov: num }, required: ['eye', 'look', 'fov'] },
      points: { type: 'array', items: { type: 'array', items: num }, description: '[x, y, z, 화소x, 화소y] 10~14개, 화소는 원본 크기' },
    }, required: ['name', 'photo', 'h', 'start', 'points'] } },
    used: MAKE_SETTINGS.properties.used, unused: MAKE_SETTINGS.properties.unused,
  },
  required: ['model', 'outlines', 'shots', 'used', 'unused'],
};
