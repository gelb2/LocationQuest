// 정본: [플랫폼 폴더](../../AGENTS.md#플랫폼-폴더)
// 본체는 웹 게임 한 벌이고, 플랫폼 폴더에는 그 플랫폼의 프로젝트와 연결 코드만 둔다. 의존은 플랫폼 폴더 → 완성된 웹 빌드 → 본체 한 방향이다.
// 맥, 윈도, 아이폰, 아이패드 앱이 함께 쓰는 타우리 코드는 tauri/ 에 한 벌만 두고, 그 앱을 만드는 desktop/ 과 ios/ 만 부른다.
import { posix } from 'node:path';

/**
 * 폴더마다 거기에만 있어야 하는 파일 이름과, 대본이 부르는 그 플랫폼의 도구.
 * `users` 는 그 폴더의 코드를 부를 수 있는 폴더다. `lent` 에 맞는 파일과 `tool` 은 그 폴더에도 둘 수 있고 `file` 은 둘 수 없다.
 */
export const platforms = {
  ios: { title: '아이폰·아이패드', file: /\.(?:swift|mm?|xcconfig|storyboard|xib|entitlements)$|(?:^|\/)project\.yml$|\.(?:xcodeproj|xcworkspace)\//, tool: /\b(?:devicectl|xctrace|xcodebuild|xcodegen|simctl)\b/ },
  android: { title: '안드로이드', file: /\.gradle(?:\.kts)?$|(?:^|\/)(?:AndroidManifest\.xml|gradlew(?:\.bat)?|gradle\.properties)$/, tool: /platform-tools\/adb\b|\bgradlew\b/ },
  desktop: { title: '맥·윈도', tool: /@tauri-apps\/cli|\btauri['"` ]+(?:build|dev)\b/ },
  tauri: { title: '타우리 공용', users: ['desktop', 'ios'], file: /(?:^|\/)src-tauri\/|(?:^|\/)tauri(?:\.[\w-]+)?\.conf\.json$/, lent: /\.rs$/, tool: /\bcargo['"`,[ ]+(?:tauri|build|rustc)\b/ },
};
/** 다른 폴더에 있어도 되는 파일과 그 이유. 없어졌거나 걸리지 않게 된 줄이 남으면 실패한다. */
export const kept = {
  'tauri/apple/SourceReader.mm': '맥과 아이폰·아이패드가 같은 WebKit 원문 창을 쓴다. 타우리 공용 빌드가 이 파일을 부른다.',
  'game-mode/tools/unit-factory/mask.swift': '앱이 아니라 맥에서 유닛 그림의 바탕을 오려 내는 명령줄 도구다. 모형 제작기가 부른다.',
  'verification/battle-ruins/phone.mjs': '건물 잔해 작업이 쓰는 갤럭시 측정이다. 그 작업이 합쳐지면 android/tools/ 로 옮기고 이 줄을 지운다.',
  'verification/platform-folders/rules.mjs': '이 검사가 찾는 낱말이 들어 있다.',
  'verification/platform-folders/rules.test.mjs': '이 검사의 시험에 찾는 낱말이 들어 있다.',
};
const records = /^(?:references|research|evidence|records)\//, script = /\.(?:[cm]?[jt]sx?|py|sh|zsh|rb)$/;
const home = path => Object.keys(platforms).find(name => path.startsWith(name + '/'));

/** 제 폴더 밖에 있는 플랫폼 파일과 대본. `read(path)` 는 파일의 글을 준다. */
export function misplaced(paths, read) {
  const out = [];
  for (const path of paths) {
    if (records.test(path)) continue;
    for (const [name, { title, users = [], file, lent, tool }] of Object.entries(platforms)) {
      const at = home(path);
      if (at === name) continue;
      const found = file?.test(path) ? '프로젝트 파일' : !users.includes(at) && (lent?.test(path) ? '러스트 코드' : script.test(path) && tool.exec(read(path))?.[0]);
      if (found) out.push({ path, name, say: `${path} 는 ${title} 것(${found})입니다. ${name}/ 에 두세요.` });
    }
  }
  return out;
}

const imported = /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*|\bnew URL\(\s*)(['"`])([^'"`]+)\1/g;
/** 러스트가 다른 파일을 부르는 두 꼴. 앞의 것은 바로 윗줄의 조건까지 함께 읽는다. */
const rust = /(?:#\[cfg\(([^\n]*)\)\]\s*)?#\[path = "([^"]+)"\]|include_(?:str|bytes)!\(\s*"([^"]+)"/g;
/** 공용 러스트가 플랫폼 폴더를 고르는 조건. 이 조건이 붙은 `mod` 한 줄만 두고, 나머지는 플랫폼 폴더가 공용 코드를 부른다. */
const chosen = { desktop: 'desktop', ios: 'target_os = "ios"' };
/** 본체와 검사가 플랫폼 폴더를 부르는 자리. 플랫폼 폴더끼리 부르는 것과 공용 코드가 플랫폼 폴더를 조건 없이 부르는 것도 막는다. */
export function backward(paths, read) {
  const out = [];
  for (const path of paths) {
    if (records.test(path) || path.startsWith('verification/platform-folders/')) continue;
    const from = home(path), calls = /\.[cm]?[jt]sx?$/.test(path) ? [...read(path).matchAll(imported)].map(([, , to]) => ({ to })) : path.endsWith('.rs') ? [...read(path).matchAll(rust)].map(([, when, mod, text]) => ({ to: './' + (mod ?? text), when: mod && when })) : [];
    for (const { to, when } of calls) {
      if (!to.startsWith('.')) continue;
      const target = home(posix.normalize(posix.join(posix.dirname(path), to)));
      if (!target || target === from || platforms[target].users?.includes(from) || (from === 'tauri' && when && when === chosen[target])) continue;
      out.push(`${path} 가 ${target}/ 의 ${to.replace(/^\.\/(?=\.\.\/)/, '')} 를 부릅니다. ${from === 'tauri' ? '공용 코드는 조건이 붙은 mod 한 줄로만 플랫폼 폴더를 고릅니다.' : from ? '플랫폼 폴더끼리는 부르지 않습니다.' : '본체와 검사는 플랫폼 폴더를 부르지 않습니다.'}`);
    }
  }
  return out;
}

export function judge(paths, read, reasons = kept) {
  const wrong = misplaced(paths, read), hit = new Set(wrong.map(({ path }) => path));
  return [
    ...wrong.filter(({ path }) => !reasons[path]).map(({ say }) => say),
    ...backward(paths, read),
    ...Object.keys(reasons).filter(path => !hit.has(path)).map(path => `${path} 는 더 걸리지 않습니다. 예외 목록에서 지우세요.`),
  ];
}
