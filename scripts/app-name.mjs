// 정본: [앱 이름](../AGENTS.md#앱-이름)
// 스토어와 앱에 보이는 이름과 번들 ID는 여기 한 곳에서 정한다. 값을 적어 두는 설정 파일은 verification/check-app-name.mjs 가 이 값과 견준다.

/** 창 제목, 화면, 스토어에 보이는 이름. */
export const title = 'ARGOS: Seoul Breach';
/** 파일과 폴더의 이름. 윈도와 맥의 파일 이름에는 쌍점을 쓰지 못한다. */
export const file = 'ARGOS Seoul Breach';
/** 번들 ID이자 안드로이드 패키지 이름. 스토어에 등록한 뒤에는 바꾸지 못한다. */
export const id = 'studio.sass.argos.seoulbreach';
/** 앞 이름의 번들 ID. 데스크톱 앱이 이 이름의 저장 폴더에서 진행 기록을 한 번 옮겨 적는다. */
export const former = 'com.gelb2.locationquest';
/** 웹 서비스의 이름. 웹에서만 보인다. */
export const service = 'LocationQuest';

/** 맥과 윈도의 판마다 다른 이름과 번들 ID. 치트판과 측정판은 저장 자리 하나를 함께 쓴다. */
export function desktop({ sandbox = false, cheat = false, measure = false } = {}) {
  const kind = [sandbox && 'Sandbox', cheat ? 'Validation' : measure && 'Measure'].filter(Boolean);
  return {
    name: [file, ...kind].join(' '), title: [title, ...kind].join(' '),
    id: [id, sandbox && 'sandbox', (cheat || measure) && 'validation'].filter(Boolean).join('.'),
  };
}

/** 아이폰과 아이패드의 정식 앱과 시험 앱. 이름은 홈 화면에 보이는 것이고, 시험 앱은 따로 깔린다. */
export const ios = { app: { name: 'Seoul Breach', id }, trial: { name: 'SB 치트', id: id + '.validation' } };

const atlas = { id: 'studio.sass.argos.seoulatlas', name: 'Seoul Atlas' };

export function iosVariant(product, channel) {
  if (product !== 'atlas' && product !== 'breach') throw new RangeError('Unknown iOS product: ' + product);
  if (channel !== 'dev' && channel !== 'prod') throw new RangeError('Unknown iOS channel: ' + channel);
  const identity = product === 'atlas' ? atlas : ios.app;
  return channel === 'dev' ? { id: identity.id + '.dev', name: identity.name + ' Dev' } : { ...identity };
}

/** 데스크톱과 안드로이드의 두 앱. name 은 파일과 실행 파일 이름, title 은 창 제목과 앱 화면의 이름이다(세션 판단: Atlas 에는 ARGOS 를 붙이지 않는다). */
export function appVariant(product, channel) {
  const { id: variantId } = iosVariant(product, channel);
  const shown = product === 'atlas' ? { name: atlas.name, title: atlas.name } : { name: file, title };
  const suffix = channel === 'dev' ? ' Dev' : '';
  return { id: variantId, name: shown.name + suffix, title: shown.title + suffix };
}

export const nameable = path => /\.(?:html|m?js|webmanifest)$/.test(path);

/** 완성된 웹 빌드의 파일을 앱에 넣을 때 화면에 보이는 이름만 바꾼다. 바꿀 것이 없으면 받은 바이트를 그대로 돌려준다. */
export function named(path, bytes, appTitle = title) {
  if (!nameable(path) || !bytes.includes(service)) return bytes;
  return Buffer.from(bytes.toString('utf8').replaceAll(service, () => appTitle));
}
