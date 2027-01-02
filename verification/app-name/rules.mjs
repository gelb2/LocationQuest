// 정본: [앱 이름](../../AGENTS.md#앱-이름)
// 값을 적어 두는 설정 파일이 scripts/app-name.mjs 와 같은지, 앱 폴더에 웹 서비스의 이름이 다시 들어오지 않았는지 본다.
import { appVariant, file, former, id, ios, iosVariant, title } from '../../scripts/app-name.mjs';

const tauri = 'tauri/src-tauri/tauri.conf.json', trial = 'tauri/src-tauri/tauri.validation.conf.json', phone = 'tauri/src-tauri/tauri.ios.conf.json', desk = 'desktop/tauri/src/mod.rs';
const gradle = 'android/app/build.gradle', xcode = 'ios/native/project.yml';
const standalone = 'ios/native/application.yml';
const json = pick => text => pick(JSON.parse(text)), found = pattern => text => pattern.exec(text)?.[1];

/** [파일, 무엇, 읽는 법, 있어야 할 값] */
export const places = [
  [tauri, '묶음 이름', json(conf => conf.productName), file],
  [tauri, '실행 파일 이름', json(conf => conf.mainBinaryName), file],
  [tauri, '번들 ID', json(conf => conf.identifier), id],
  [tauri, '창 제목', json(conf => conf.app.windows[0].title), title],
  // 치트판과 측정판의 이름은 desktop/tauri/scripts/app.mjs 가 넘긴다. 여기 적으면 두 곳이 된다.
  [trial, '묶음 이름', json(conf => conf.productName), undefined],
  [trial, '번들 ID', json(conf => conf.identifier), undefined],
  ['tauri/shell/index.html', '빈 화면의 제목', found(/<title>([^<]*)<\/title>/), title],
  [desk, '앞 이름의 번들 ID', found(/const FORMER: &str = "([^"]*)"/), former],
  [xcode, '번들 ID', found(/PRODUCT_BUNDLE_IDENTIFIER: (\S+)/), '${LQ_APP_ID}'],
  [xcode, '홈 화면 이름', found(/ CFBundleDisplayName: (.+)/), '${LQ_APP_NAME}'],
  [standalone, '번들 ID', found(/ CFBundleIdentifier: (.+)/), '$(PRODUCT_BUNDLE_IDENTIFIER)'],
  [standalone, '홈 화면 이름', found(/ CFBundleDisplayName: (.+)/), '$(LQ_DISPLAY_NAME)'],
  [phone, '창 제목', json(conf => conf.app.windows[0].title), title],
  [phone, '번들 ID', json(conf => conf.identifier), undefined],
  ['android/app/src/main/AndroidManifest.xml', '앱 이름', found(/android:label="([^"]*)"/), title],
  [gradle, 'Atlas 패키지 이름', found(/\n        atlas \{[^}]*?applicationId '([^']*)'/), iosVariant('atlas', 'prod').id],
  [gradle, 'Breach 패키지 이름', found(/\n        breach \{[^}]*?applicationId '([^']*)'/), id],
  [gradle, '개발판 패키지 꼬리', found(/applicationIdSuffix '([^']*)'/), '.dev'],
  ['android/app/src/atlas/AndroidManifest.xml', '앱 이름', found(/android:label="([^"]*)"/), appVariant('atlas', 'prod').title],
  ['android/app/src/atlasDebug/AndroidManifest.xml', '앱 이름', found(/android:label="([^"]*)"/), appVariant('atlas', 'dev').title],
  ['android/app/src/breachDebug/AndroidManifest.xml', '앱 이름', found(/android:label="([^"]*)"/), appVariant('breach', 'dev').title],
  ['game-map/src/battle/opening/markup.js', '오프닝의 마지막 제목', found(/class="end-title">([^<]*)</), title.toUpperCase()],
];

/** 앱 폴더에 있어도 되는 내부 이름과 까닭. 없어진 줄이 남으면 실패한다. */
export const inside = [
  ['desktop/tauri/package.json', 'locationquest-desktop', 'npm 꾸러미 이름'],
  ['tauri/shell/index.html', 'locationquest-prd', '문서 검사가 읽는 PRD 링크'],
  [desk, former, '진행 기록을 옮겨 올 앞 이름의 폴더'],
  [gradle, 'locationQuestOrigin', '빌드할 때 넘기는 값의 이름'],
  [gradle, 'app.locationquest.android', '코드의 이름공간. 설치되는 이름은 applicationId 다'],
  ['android/settings.gradle', 'LocationQuestAndroid', 'Gradle 프로젝트 이름'],
];

const app = /^(?:desktop|ios|android|tauri)\/(?!.*(?:\.(?:md|lock|png|ico|icns)|package-lock\.json)$)/, anyway = /location[ _-]?quest/i;
// 앱을 묶을 때 바꾸는 이름은 `LocationQuest` 한 꼴뿐이다. 다른 꼴로 적으면 앱에 그대로 남는다.
const game = /^game-(?:map|mode)\/(?:(?:index|explore|battle)\.html|src\/(?!.*\.test\.js$).*\.(?:m?js|json|html|inc|css))$/, apart = /LOCATION[ _-]?QUEST|[Ll]ocation[ _-]Quest/;

export function judgeIosVariants(resolveVariant = iosVariant) {
  const expected = [
    ['atlas', 'prod', 'studio.sass.argos.seoulatlas', 'Seoul Atlas'],
    ['atlas', 'dev', 'studio.sass.argos.seoulatlas.dev', 'Seoul Atlas Dev'],
    ['breach', 'prod', 'studio.sass.argos.seoulbreach', 'Seoul Breach'],
    ['breach', 'dev', 'studio.sass.argos.seoulbreach.dev', 'Seoul Breach Dev'],
  ];
  const errors = [];
  for (const [product, channel, id, name] of expected) {
    const edition = resolveVariant(product, channel);
    if (edition?.id !== id || edition?.name !== name || edition?.id === ios.trial.id) {
      errors.push(`scripts/app-name.mjs ${product}/${channel}의 이름과 번들 ID는 ${name}, ${id}여야 합니다.`);
    }
  }
  return errors;
}

export function judge(paths, read, { values = places, allowed = inside } = {}) {
  const errors = judgeIosVariants(), used = new Set();
  for (const [path, what, take, wanted] of values) {
    const now = paths.includes(path) ? take(read(path)) : '(파일 없음)';
    if (now !== wanted) errors.push(`${path} 의 ${what}: ${now ?? '(없음)'}. ${wanted === undefined ? '여기에는 적지 않습니다.' : `${wanted} 여야 합니다(scripts/app-name.mjs).`}`);
  }
  for (const path of paths) {
    if (game.test(path)) for (const [i, line] of read(path).split('\n').entries()) if (apart.test(line)) errors.push(`${path}:${i + 1} 앱을 묶을 때 바뀌지 않는 이름입니다: ${apart.exec(line)[0]}`);
    if (!app.test(path)) continue;
    const words = allowed.filter(([where]) => where === path).map(([, word]) => word);
    for (const [i, line] of read(path).split('\n').entries()) {
      const left = words.reduce((text, word) => { if (text.includes(word)) used.add(path + ' ' + word); return text.replaceAll(word, ''); }, line);
      if (anyway.test(left)) errors.push(`${path}:${i + 1} 앱에 웹 서비스의 이름이 있습니다: ${line.trim().slice(0, 120)}`);
    }
  }
  for (const [path, word] of allowed) if (!used.has(path + ' ' + word)) errors.push(`${path} 에 ${word} 가 없습니다. 허용 목록에서 지우세요.`);
  return errors;
}
