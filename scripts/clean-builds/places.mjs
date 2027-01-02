// 정본: [빌드 정리](../../INFRASTRUCTURE-MIGRATION-CANON.md#빌드-정리)
// 빌드가 놓이는 자리의 표. 여기에 없는 자리는 찾지도 지우지도 않는다. 자리를 더할 때는 이 표에 한 줄을 더한다.
import { appVariant, former, id as now, iosVariant } from '../app-name.mjs';

/** 화면과 기록에 적는 플랫폼 이름. 아이폰·아이패드는 서명한 기기용, 서명 없는 기기용, 맥에서 iPad 앱으로 켤 것, 시뮬레이터용이 서로를 대신하지 못해 따로 센다. */
export const platforms = { web: '웹', mac: '맥', windows: '윈도', iphone: '아이폰·아이패드', unsigned: '아이폰·아이패드 서명 없음', ipadOnMac: '맥에서 켜는 아이패드 앱', simulator: '아이폰·아이패드 시뮬레이터', android: '안드로이드' };

// at    작업 사본(또는 DerivedData)에서 본 자리. * 는 폴더 하나의 이름이고 .으로 시작하는 이름은 고르지 않는다.
// shape 빌드의 모양. web 은 지도와 게임 모드의 웹 빌드, pack 은 아이폰 앱에 넣는 웹 빌드 묶음, app·setup·package 는 맥과 iOS의 앱, 윈도 설치 파일, 안드로이드 파일이다.
// id    앱 식별자가 없는 웹 빌드가 어디에 쓰이는지.
// copy  실험하려고 원본을 다시 서명하거나 옮긴 사본. 원본이 있으면 최신으로 치지 않는다.
// cheat 치트 빌드만 놓이는 자리. 치트 표식이 없으면 무엇인지 몰라 건드리지 않는다.
const tauri = '.local-data/tauri/', release = 'release/bundle/', ios = '.local-data/ios/', products = 'derived-*/Build/Products/*/*.app';
const variants = ['atlas', 'breach'].flatMap(product => ['prod', 'dev'].map(channel => ({
  ...iosVariant(product, channel), directory: `${ios}variants/${product}/${channel}/`,
  entry: product === 'atlas' ? 'explore.html' : 'battle.html',
})));
/** 맥·윈도 독립 앱. 이름은 설치 파일의 앞머리이고, 웹 폴더는 iOS 의 같은 앱과 서로 밀어내지 않게 따로 센다. */
const desktopVariants = ['atlas', 'breach'].flatMap(product => ['prod', 'dev'].map(channel => ({
  ...appVariant(product, channel), directory: `${tauri}variants/${product}/${channel}/`,
  entry: product === 'atlas' ? 'explore.html' : 'battle.html',
})));
export const places = [
  { at: '.local-data/dist/*', shape: 'web', id: '게임' },
  { at: '.local-data/cheat-build', shape: 'web', id: '게임', cheat: true },
  // 손으로 옮겨 둔 앞선 빌드. 비슷한 이름의 다른 자료를 고르지 않게 이름을 그대로 적는다.
  { at: '.local-data/cheat-build-old1228', shape: 'web', id: '게임', cheat: true, copy: true },
  { at: '.local-data/cheat-6ecaa3628', shape: 'web', id: '게임', cheat: true },
  ...['cheat-7e04514ad', 'astra-backup-1228', 'phone/web-a0', 'phone/web-d2', 'phone/web-d5', 'phone/web-d8', 'phone/web-d9'].map(name => ({ at: '.local-data/' + name, shape: 'web', id: '게임', cheat: true, copy: true })),
  { at: tauri + 'site', shape: 'web', id: '데스크톱 앱의 게임' },
  { at: tauri + 'site-standalone', shape: 'web', id: 'iOS 앱의 공용 웹 빌드' },
  { at: tauri + 'site-validation', shape: 'web', id: '데스크톱 앱의 게임', cheat: true },
  { at: tauri + 'web', shape: 'web', id: '데스크톱 앱에 넣는 폴더' },
  { at: tauri + 'web-validation', shape: 'web', id: '데스크톱 앱에 넣는 폴더', cheat: true },
  { at: tauri + 'kept/' + tauri + 'web', shape: 'web', id: '데스크톱 앱에 넣는 폴더', copy: true },
  { at: tauri + 'target/' + release + 'macos/*.app', shape: 'app' },
  { at: tauri + 'kept/' + tauri + 'target/' + release + 'macos/*.app', shape: 'app', copy: true },
  { at: tauri + 'astra/variants/*.app', shape: 'app', copy: true },
  { at: tauri + 'cold/*.app', shape: 'app', copy: true },
  // 맥 회차(ios/scripts/round.mjs)가 재려고 판마다 복사해 둔 치트 앱.
  { at: '.local-data/mac/apps/*/*.app', shape: 'app', cheat: true, copy: true },
  { at: tauri + 'target/' + release + 'nsis/*-setup.exe', shape: 'setup' },
  { at: tauri + 'target/x86_64-pc-windows-msvc/' + release + 'nsis/*-setup.exe', shape: 'setup' },
  { at: ios + 'web', shape: 'pack', id: '아이폰 앱에 넣는 묶음' },
  { at: ios + 'web-old1228', shape: 'pack', id: '아이폰 앱에 넣는 묶음', copy: true },
  { at: ios + 'derived*/Build/Products/*/*.app', shape: 'app' },
  { at: ios + 'xcode/*/Build/Products/*/*.app', shape: 'app' },
  // 시험판과 정식 앱의 작업 폴더에서는 구운 앱과 넣을 웹 파일만 본다. 프로젝트, 라이브러리, 기록은 보지 않는다. 보관용 묶음(.xcarchive)은 디버그 기호와 배포 복구 자료가 들어 있어 표에 넣지 않는다.
  { at: ios + 'trial/assets/web', shape: 'pack', id: '아이폰 앱에 넣는 묶음' },
  { at: ios + 'trial/' + products, shape: 'app' },
  { at: ios + 'trial-astra-before/assets/web', shape: 'pack', id: '아이폰 앱에 넣는 묶음', copy: true },
  { at: ios + 'trial-astra-before/' + products, shape: 'app', copy: true },
  { at: ios + 'app/assets/web', shape: 'web', id: '아이폰 정식 앱에 넣는 폴더' },
  { at: ios + 'app/' + products, shape: 'app' },
  ...variants.flatMap(({ directory, id, entry }) => [
    { at: directory + 'assets/web', shape: 'web', id, entry },
    { at: directory + 'derived/Build/Products/*/*.app', shape: 'app', id, entry },
    { at: directory + products, shape: 'app', id, entry },
  ]),
  ...desktopVariants.map(({ directory, id, entry }) => ({ at: directory + 'web', shape: 'web', id: id + ' 데스크톱', entry })),
  // 앞은 flavor 를 나누기 전의 자리, 뒤는 flavor/빌드 종류다.
  { at: 'android/app/build/outputs/apk/*/*.apk', shape: 'package' },
  { at: 'android/app/build/outputs/apk/*/*/*.apk', shape: 'package' },
  { at: 'android/app/build/outputs/bundle/*/*.aab', shape: 'package' },
];
/** Xcode의 공용 폴더. info.plist의 WorkspacePath가 이 저장소의 작업 사본 안인 것만 본다. */
export const derived = { folder: 'Library/Developer/Xcode/DerivedData', at: 'Build/Products/*/*.app', shape: 'app' };

/** 웹 빌드가 만드는 이름. 이 밖의 파일이 폴더에 있으면 사람이 둔 것으로 보고 남긴다. */
export const made = {
  web: /^(?:game-map|game-mode|api|seoul-events|source-reader|commit|source\.json|inputs\.json|favicon\.ico|manifest\.webmanifest|icon\.svg|(?:apple-touch-|icon-)[\w-]+\.png|game-map\.lock|\.DS_Store)$/,
  pack: /^(?:builds|files|builds\.json|api\.json|pair\.js|\.DS_Store)$/,
};

/** 이 저장소의 앱. 앞 이름으로 만든 앱은 새 이름의 앞 판이다. */
/** 아이폰 시험판의 실행 파일. LQCheat 는 앞 이름이다. */
export const cheatPrograms = ['SBCheat', 'LQCheat'];
/** 앱 식별자에서 실험마다 붙인 마디를 떼고 지금 이름으로 맞춘다. 이 저장소의 앱이 아니거나 모르는 마디가 남으면 undefined. */
export function ownId(id) {
  if (variants.some(variant => variant.id === id)) return id;
  const plain = id.replace(/\.astra\.[\w-]+/, '').replace(/\.(?:k|lq)[a-z]?\d{9,}/g, '').replace(/(\.(?:validation|cheat))\..*$/, '$1');
  for (const base of [now, former]) if (plain.startsWith(base) && /^(?:\.sandbox)?(?:\.(?:validation|cheat))?$/.test(plain.slice(base.length))) return now + plain.slice(base.length);
}
/** 윈도 설치 파일은 이름이 앱 이름_판_종류-setup.exe 이다. */
export function setupId(file) {
  const variant = desktopVariants.find(({ name }) => file.startsWith(name + '_'));
  if (variant) return variant.id;
  const [, app] = /^(?:LocationQuest|ARGOS Seoul Breach)((?: Sandbox)?(?: (?:Validation|Measure))?)_/.exec(file) ?? [];
  if (app !== undefined) return now + (app.includes('Sandbox') ? '.sandbox' : '') + (/Validation|Measure/.test(app) ? '.validation' : '');
}
