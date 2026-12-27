// 정본: [문서 관계도의 검사](../CANONICAL.md#문서와-코드의-연결-검사)
// 문서의 링크와 코드 경로가 실제로 있는지, 모듈마다 담당 정본을 가리키는지, 관계도가 정본·스킬·모듈을 모두 싣는지 확인한다.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gradeOf, inspectRank, inspectTranslations } from './doc-rank.mjs';
import { isProjectDocument } from './document-authority.mjs';

// The root references/ holds preserved copies of other repositories; a skill's references/ folder is checked.
const skipDirs = new Set(['.git', '.next', '.open-next', '.wrangler', 'node_modules', '.terrain-cache', '.vercel', 'build', '__pycache__']);
const untrackedRoots = ['public/game-map/', 'public/game-mode/', 'game-map/.terrain-cache/', '.terrain-cache/', 'node_modules/', '.next/', '.open-next/', '.wrangler/', '.git/'];
const scheme = /^(?:[a-z][a-z\d+.-]*:|\/\/)/iu;

function listFiles(root) {
  const git = spawnSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8', maxBuffer: 64 << 20 });
  if (git.status !== 0) return walk(root);
  return git.stdout.split('\0').filter(path => path && existsSync(resolve(root, path)));
}

function walk(root, prefix = '') {
  const out = [];
  for (const entry of readdirSync(resolve(root, prefix), { withFileTypes: true })) {
    const path = posix.join(prefix, entry.name);
    if (entry.isDirectory()) { if (!skipDirs.has(entry.name) && path !== 'references') out.push(...walk(root, path)); }
    else out.push(path);
  }
  return out;
}

// GitHub와 같은 방식으로 제목에서 앵커를 만든다.
export function slug(text) {
  return text.replace(/!?\[([^\]]*)\]\([^)]*\)/gu, '$1').replace(/[`*]/gu, '').trim().toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, '').replace(/ /gu, '-');
}

function stripFences(text) {
  return text.replace(/^(```|~~~)[^\n]*\n[\s\S]*?^\1[ \t]*$/gmu, '').replace(/<!--[\s\S]*?-->/gu, '');
}

function anchors(text) {
  const seen = new Map();
  const out = new Set();
  for (const [, title] of stripFences(text).matchAll(/^#{1,6}[ \t]+(.+?)[ \t#]*$/gmu)) {
    const base = slug(title);
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    out.add(count ? `${base}-${count}` : base);
  }
  for (const [, id] of text.matchAll(/\bid=["']([^"']+)["']/gu)) out.add(id);
  return out;
}

export function inspectDocumentLinks(root) {
  const files = listFiles(root);
  const fileSet = new Set(files);
  const dirSet = new Set(files.flatMap(path => path.split('/').slice(0, -1).map((_, index, parts) => parts.slice(0, index + 1).join('/'))));
  const exists = path => fileSet.has(path) || dirSet.has(path);
  const read = path => readFileSync(resolve(root, path), 'utf8');
  const anchorCache = new Map();
  const lengths = new Map();
  const anchorsOf = path => {
    if (!anchorCache.has(path)) anchorCache.set(path, anchors(read(path)));
    return anchorCache.get(path);
  };
  const errors = [];
  const docs = files.filter(isProjectDocument);
  const linksTo = new Map(docs.map(doc => [doc, new Set()]));

  // 1. 모든 문서의 상대 링크와 앵커
  function checkTarget(doc, href, label) {
    if (!href || scheme.test(href) || href.startsWith('/') || href.startsWith('mailto:')) return null;
    const [rawPath, anchor] = href.split('#');
    let path, fragment;
    try {
      path = rawPath ? posix.join(posix.dirname(doc), decodeURIComponent(rawPath)).replace(/\/$/u, '') : doc;
      fragment = anchor && decodeURIComponent(anchor);
    } catch { return `${doc}: ${label} ${href} 주소의 문자 인코딩이 잘못됐습니다.`; }
    // 허브의 형제 프로젝트와 공유 문서는 독립 체크아웃에서 검사할 수 없다.
    // 허브를 벗어나거나 자기 저장소로 돌아오는 상대 경로는 이동 후 깨진다.
    if (path === '..' || path.startsWith('../')) {
      const [, sibling, ...rest] = path.split('/');
      if (!rest.length || sibling === '..' || sibling === 'LocationQuest' || sibling === posix.basename(root))
        return `${doc}: ${label} ${href} 저장소 밖으로 연결됩니다.`;
      return null;
    }
    if (untrackedRoots.some(prefix => (path + '/').startsWith(prefix))) return null;
    if (!exists(path)) return `${doc}: ${label} ${href} 경로가 없습니다.`;
    if (linksTo.has(doc)) {
      const target = dirSet.has(path) ? path + '/README.md' : path;
      if (target !== doc && linksTo.has(target)) linksTo.get(doc).add(target);
    }
    const line = fragment?.match(/^L(\d+)(?:-L?(\d+))?$/u);
    if (line) {
      if (!fileSet.has(path)) return `${doc}: ${label} ${href} 폴더에 줄 번호가 있습니다.`;
      if (!lengths.has(path)) {
        const source = read(path);
        lengths.set(path, source.split('\n').length - Number(!source || source.endsWith('\n')));
      }
      const first = Number(line[1]), last = Number(line[2] ?? first), total = lengths.get(path);
      if (first < 1 || last < first || last > total)
        return `${doc}: ${label} ${href} 줄 범위가 잘못됐습니다. 파일은 ${total}줄입니다.`;
      return null;
    }
    if (fragment && /\.md$/u.test(path) && !anchorsOf(path).has(fragment)) {
      return `${doc}: ${label} ${href} 절이 없습니다.`;
    }
    return null;
  }
  for (const doc of docs) {
    const html = doc.endsWith('.html');
    const text = html ? read(doc) : stripFences(read(doc)).replace(/`[^`\n]*`/gu, '');
    const links = [...text.matchAll(/\b(?:href|src)\s*=\s*["']([^"']+)["']/giu)].map(match => match[1]);
    if (!html) {
      for (const [, path] of text.matchAll(/\]\(<?([^\s)>]+)>?(?:\s+["'][^"']*["'])?\)/gu)) links.push(path);
      for (const [, path] of text.matchAll(/^ {0,3}\[[^\]^\n]+\]:[ \t]+<?([^\s>]+)>?/gmu)) links.push(path);
    }
    for (const href of links) {
      const error = checkTarget(doc, href, '링크');
      if (error) errors.push(error);
    }
  }

  // 2. 문서에 적은 코드 경로. 지난 기록과 영문판은 쓰던 때의 경로를 둔다.
  const rootNames = new Set(files.map(path => path.split("/")[0]));
  const canonDocs = docs.filter(path => path.endsWith('.md') && !path.endsWith('.en.md') && (path.endsWith('README.md') || gradeOf(read(path)) !== '기록'));
  for (const doc of canonDocs) {
    const text = stripFences(read(doc));
    for (const { 0: whole, 1: token, index } of text.matchAll(/`([^`\n]+)`/gu)) {
      if (!/^[\w.@\-[\]]+(?:\/[\w.@\-[\]]+)+\/?$/u.test(token) || scheme.test(token)) continue;
      if (/브랜치/u.test(text.slice(Math.max(0, index - 8), index + whole.length + 8))) continue;
      const path = token.replace(/\/$/u, '');
      const first = path.split('/')[0];
      const local = posix.join(posix.dirname(doc), path);
      const fromDoc = exists(posix.join(posix.dirname(doc), first));
      if (!rootNames.has(first) && !fromDoc) continue;
      if (untrackedRoots.some(prefix => (path + '/').startsWith(prefix) || (local + '/').startsWith(prefix))) continue;
      if (!exists(path) && !exists(local)) errors.push(`${doc}: \`${token}\` 경로가 없습니다.`);
    }
  }

  // 3. 모듈의 진입 파일에서 담당 정본으로
  const modules = moduleDirectories(root, files);
  for (const dir of modules) {
    const entries = files.filter(path => posix.dirname(path) === dir);
    const marked = entries.map(path => {
      const head = read(path).split('\n').slice(0, 12).join('\n');
      const match = head.match(/정본[^\n]*?\]\(((?:\.\.?\/)+[^\s)#]+\.md)(#[^\s)]+)?\)/u);
      return match && { path, href: match[1] + (match[2] ?? '') };
    }).find(Boolean);
    if (!marked) { errors.push(`${dir}/: 진입 파일이나 README의 첫 줄 근처에 \`정본: [이름](경로.md#절)\` 링크가 없습니다.`); continue; }
    const error = checkTarget(marked.path, marked.href, '정본 링크');
    if (error) errors.push(error);
  }

  // 4. 관계도가 모든 정본·스킬·에이전트·모듈을 싣는지
  const canonical = read('CANONICAL.md');
  const listed = new Set([...stripFences(canonical).matchAll(/\]\(<?([^\s)>#]+)/gu)].map(match => posix.normalize(match[1]).replace(/\/$/u, '')));
  const required = [
    ...docs.filter(path => /CANON\.md$/u.test(path) || /^design\/[^/]+\.md$/u.test(path)),
    ...files.filter(path => /^\.agents\/skills\/[^/]+\/SKILL\.md$/u.test(path) || /^\.claude\/agents\/[^/]+\.md$/u.test(path)),
    '.agents/team/BRIEF.md', '.agents/team/COORDINATOR.md',
  ];
  for (const path of required) if (!listed.has(path)) errors.push(`CANONICAL.md에 ${path} 링크가 없습니다.`);
  // 스킬·에이전트 표의 쓰는 때 칸은 그 파일 머리말의 description과 같아야 한다.
  for (const path of required.filter(path => path.startsWith('.agents/skills/') || path.startsWith('.claude/agents/'))) {
    const description = read(path).match(/^---\n[\s\S]*?^description:[ \t]*(.+?)[ \t]*$[\s\S]*?^---$/mu)?.[1];
    if (!description) errors.push(`${path}: 머리말에 description이 없습니다.`);
    else if (!canonical.includes(`| ${description} |`)) errors.push(`CANONICAL.md의 ${path} 줄 설명이 머리말 description과 다릅니다.`);
  }
  for (const dir of modules) {
    if (![...listed].some(path => path === dir || posix.dirname(path) === dir)) errors.push(`CANONICAL.md에 ${dir}/ 모듈 링크가 없습니다.`);
  }

  // 5. 사라지는 임시 폴더를 기록에 남기지 않는다.
  for (const path of [...docs, ...files.filter(path => /^game-map\/geodata\/[^/]+\.json$/u.test(path))]) {
    if (/\/\.claude\/jobs\/|\/private\/var\/folders\//u.test(read(path))) errors.push(`${path}: 임시 작업 폴더 경로를 기준 폴더의 보관 위치로 바꾸세요.`);
  }
  const roots = ['PRD.md', 'CANONICAL.md', 'README.md', 'README.en.md'];
  const reached = new Set(roots.filter(path => linksTo.has(path)));
  for (const source of reached) for (const path of linksTo.get(source)) reached.add(path);
  const unreachable = docs.filter(doc => !reached.has(doc));
  for (const doc of unreachable.filter(path => path.endsWith('.md'))) errors.push(`${doc}: 어느 문서에서도 닿지 않습니다. 담당 정본이나 관계도에서 링크하세요.`);

  // 6. 문서의 위계와 코드 주석, 국문과 영문의 짝
  const rank = inspectRank({ files, docs, read, anchorsOf, strip: stripFences });
  const translations = inspectTranslations({ docs, read, strip: stripFences });
  errors.push(...rank.errors, ...translations.errors);
  return { docs: docs.length, modules: modules.length, comments: rank.comments, pairs: translations.pairs, behind: translations.behind, errors, unreachable };
}

// 기능·계층마다 담당 정본을 하나씩 가리키는 폴더
export function moduleDirectories(root, files = listFiles(root)) {
  const dirs = new Set(['src/app', 'game-map/src', 'game-map/tools', 'db/migrations', 'scripts', 'verification']);
  for (const path of files) {
    const parts = path.split('/');
    if (parts[0] === 'src' && ['features', 'entities', 'shared'].includes(parts[1]) && parts.length > 3) dirs.add(parts.slice(0, 3).join('/'));
    if (parts[0] === 'game-map' && parts[1] === 'src' && parts.length > 3) dirs.add(parts.slice(0, 3).join('/'));
    if (parts[0] === 'game-map' && parts[1] === 'tools' && parts.length > 3) dirs.add(parts.slice(0, 3).join('/'));
  }
  return [...dirs].filter(dir => existsSync(resolve(root, dir))).sort();
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { docs, modules, comments, pairs, behind, errors } = inspectDocumentLinks(resolve(process.argv[2] ?? dirname(dirname(fileURLToPath(import.meta.url)))));
  if (behind.length) console.log(`번역이 밀린 영문판 ${behind.length}편\n` + behind.join('\n'));
  if (errors.length) {
    console.error(errors.join('\n'));
    console.error(`문서·코드 연결 오류 ${errors.length}건`);
    process.exitCode = 1;
  } else {
    console.log(`문서 ${docs}편의 링크·코드 경로·위계, 코드 주석의 문서 링크 ${comments}곳, 모듈 ${modules}곳의 담당 정본, 영문판 ${pairs}편의 짝을 확인했습니다.`);
  }
}
