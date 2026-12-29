// 정본: [브랜치 관리](../BRANCH-MANAGEMENT.md)
// 커밋·푸시 직전에 변경된 파일만 빠르게(<1초) 정적 검사한다.
// 4가지 차단 규칙: (1) frustumCulled 끄기 (2) 정식 앱 치트 오염 (3) 보호 원본 변경·삭제 (4) 비밀 파일·키 유출
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { callers as cheatCallers, marks as cheatMarks, tainted as cheatTainted } from './cheat/cheat-free.mjs';

const MAX_TEXT_BYTES = 2 * 1024 * 1024;
const MAX_GIT_BUFFER = 16 * 1024 * 1024;

const FRUSTUM_EXT = /\.[cm]?[jt]sx?$/;
const TEST_OR_FIXTURE = /\.(?:test|fixture)\.[cm]?[jt]sx?$/;
const FRUSTUM_HINT = /frustum|culled|\\u|\\x/i;
const CHEAT_OUTPUT_EXT = /\.(?:m?js|[jt]sx?|css|html|webmanifest|rs)$/;
const CHEAT_CALLER_EXT = /\.(?:m?js|[jt]sx?|css|html|webmanifest)$/;

const SELF_SECRET_EXCLUDED = new Set([
  'verification/check-fast-commit.mjs',
  'verification/fast-commit.test.mjs',
]);

const SECRET_PATH_RULES = [
  { rule: '비밀 폴더(.secrets/)', test: path => /(?:^|\/)\.secrets(?:\/|$)/i.test(path) },
  {
    rule: '환경 변수 파일(.env)',
    test: path => {
      const base = posix.basename(path).toLowerCase();
      if (base === '.env.example') return false;
      return base === '.env' || base.startsWith('.env.');
    },
  },
];

const SECRET_CONTENT_RULES = [
  {
    rule: '개인 키 블록',
    pattern: /-----BEGIN (?:RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----/g,
    checkPlaceholder: false,
  },
  {
    rule: 'Anthropic API 키 패턴',
    pattern: /\bsk-ant-[A-Za-z0-9_-]{20,}\b/g,
    checkPlaceholder: true,
  },
  {
    rule: 'OpenAI 프로젝트 키 패턴',
    pattern: /\bsk-proj-[A-Za-z0-9_-]{20,}\b/g,
    checkPlaceholder: true,
  },
  {
    rule: 'GitHub 토큰 패턴',
    pattern: /\bghp_[A-Za-z0-9]{36}\b/g,
    checkPlaceholder: true,
  },
  {
    rule: 'Google API 키 패턴',
    pattern: /\bAIza[0-9A-Za-z_-]{35}\b/g,
    checkPlaceholder: true,
  },
  {
    rule: 'AWS 액세스 키 패턴',
    pattern: /\bAKIA[0-9A-Z]{16}\b/g,
    checkPlaceholder: true,
  },
];

const PLACEHOLDER_WORD = /EXAMPLE|PLACEHOLDER|DUMMY|REDACTED|YOUR_KEY|YOUR-KEY|CHANGEME/i;
const REPEATED_CHAR = /(.)\1{10,}/;

/** 저장소 상대 경로를 POSIX 형식으로 정규화한다. */
export function normalizePath(path) {
  return path.replace(/\\/g, '/').replace(/^\.\//, '');
}

/** `git diff --name-status -z` 출력을 항목 배열로 바꾼다. */
export function parseNameStatusZ(buffer) {
  const tokens = buffer.toString('utf8').split('\0');
  const entries = [];
  for (let i = 0; i < tokens.length; i++) {
    const rawStatus = tokens[i];
    if (!rawStatus) continue;
    const kind = rawStatus[0];
    if (kind === 'R' || kind === 'C') {
      const oldPath = tokens[++i];
      const newPath = tokens[++i];
      if (!newPath) continue;
      entries.push({ status: rawStatus, kind, oldPath: oldPath ? normalizePath(oldPath) : undefined, path: normalizePath(newPath) });
    } else {
      const filePath = tokens[++i];
      if (!filePath) continue;
      entries.push({ status: rawStatus, kind, path: normalizePath(filePath) });
    }
  }
  return entries;
}

/** `git status --porcelain=v1 -z` 출력을 항목 배열로 바꾼다. */
export function parsePorcelainZ(buffer) {
  const tokens = buffer.toString('utf8').split('\0');
  const entries = [];
  for (let i = 0; i < tokens.length; i++) {
    const record = tokens[i];
    if (!record || record.length < 4) continue;
    const x = record[0];
    const y = record[1];
    const filePath = normalizePath(record.slice(3));
    if (x === 'R' || x === 'C' || y === 'R' || y === 'C') {
      const oldPath = tokens[++i];
      entries.push({ status: (x !== ' ' ? x : y), kind: x !== ' ' ? x : y, oldPath: oldPath ? normalizePath(oldPath) : undefined, path: filePath });
    } else if (x === '?' && y === '?') {
      entries.push({ status: 'A', kind: 'A', path: filePath });
    } else {
      const kind = y === 'D' || x === 'D' ? 'D' : (x === 'A' ? 'A' : 'M');
      entries.push({ status: `${x}${y}`.trim() || kind, kind, path: filePath });
    }
  }
  return entries;
}

/** `SOURCE-INDEX.md` 에서 보호 원본 경로와 SHA-256 해시를 읽는다. */
export function parseSourceIndex(markdown) {
  const protectedMap = new Map();
  if (!markdown) return protectedMap;
  const pattern = /^-\s+\[[^\]]+\]\(([^)#]+)\).*?SHA-256\s+`([0-9a-fA-F]{64})`/gm;
  for (const match of markdown.matchAll(pattern)) {
    const filePath = normalizePath(match[1].trim());
    const hash = match[2].toLowerCase();
    protectedMap.set(filePath, hash);
  }
  return protectedMap;
}

function sha256Hex(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

function isBinaryBuffer(buffer) {
  const sample = Math.min(buffer.length, 8192);
  for (let i = 0; i < sample; i++) {
    if (buffer[i] === 0) return true;
  }
  return false;
}

function isPlaceholderMatch(value) {
  return PLACEHOLDER_WORD.test(value) || REPEATED_CHAR.test(value);
}

function isFrustumTarget(path) {
  return (path.startsWith('game-map/src/') || path.startsWith('game-mode/src/'))
    && FRUSTUM_EXT.test(path)
    && !TEST_OR_FIXTURE.test(path);
}

function isCheatOutputTarget(path) {
  if (TEST_OR_FIXTURE.test(path)) return false;
  if (path.startsWith('public/game-map/') || path.startsWith('public/game-mode/')) return true;
  if (path.startsWith('tauri/')) {
    if (path.startsWith('tauri/tests/') || path.startsWith('tauri/scripts/')) return false;
    if (/(?:^|\/)validation(?:\/|\.|$)/i.test(path)) return false;
    return CHEAT_OUTPUT_EXT.test(path);
  }
  if (path.startsWith('ios/host/')) {
    if (path.startsWith('ios/host/validation')) return false;
    // ios/host/start.js 와 first.js 는 #[cfg(feature = "validation")] 전용 include_str! 대본이다.
    if (path === 'ios/host/start.js' || path === 'ios/host/first.js') return false;
    return CHEAT_OUTPUT_EXT.test(path);
  }
  if (path.startsWith('desktop/tauri/src/')) {
    if (path.startsWith('desktop/tauri/src/validation')) return false;
    return CHEAT_OUTPUT_EXT.test(path);
  }
  return false;
}

function isCheatCallerTarget(path) {
  return (path.startsWith('game-map/src/') || path.startsWith('game-mode/src/'))
    && !path.startsWith('game-map/src/cheat/')
    && !TEST_OR_FIXTURE.test(path)
    && CHEAT_CALLER_EXT.test(path);
}

function lineOfIndex(text, index) {
  let line = 1;
  for (let i = 0; i < index; i++) {
    if (text.charCodeAt(i) === 10) line++;
  }
  return line;
}

/** (1) frustumCulled 끄기 검사. 힌트가 없는 파일은 파서를 부르지 않는다. */
export async function checkFrustum(files) {
  const candidates = files.filter(file => isFrustumTarget(file.path) && file.text !== undefined && FRUSTUM_HINT.test(file.text));
  if (!candidates.length) return [];
  const { findBans, cure } = await import('./draw-rules/frustum-ban.mjs');
  const violations = [];
  for (const file of candidates) {
    let found;
    try {
      found = findBans(file.path, file.text);
    } catch (error) {
      violations.push({
        check: 'frustum-ban',
        file: file.path,
        message: `문법을 읽지 못했습니다: ${error.message}`,
      });
      continue;
    }
    for (const item of found) {
      violations.push({
        check: 'frustum-ban',
        file: file.path,
        line: item.line,
        column: item.column,
        message: `${item.why} (${item.text}) — ${cure}`,
      });
    }
  }
  return violations;
}

/** (2) 정식 앱 치트 오염 및 게임 코드 치트 호출 검사. */
export function checkCheat(files) {
  const violations = [];
  const outputCandidates = [];
  const callerCandidates = [];
  for (const file of files) {
    if (isCheatOutputTarget(file.path)) {
      if (CHEAT_OUTPUT_EXT.test(file.path) && file.text !== undefined) {
        outputCandidates.push([file.path, file.text]);
      } else if ((file.path.startsWith('public/game-map/') || file.path.startsWith('public/game-mode/')) && /cheat/i.test(file.path)) {
        violations.push({
          check: 'cheat-free',
          file: file.path,
          message: '정식 앱 산출물 경로에 치트 파일 이름이 들어갔습니다.',
        });
      }
    }
    if (isCheatCallerTarget(file.path) && file.text !== undefined) {
      callerCandidates.push([file.path, file.text]);
    }
  }

  for (const name of cheatTainted(outputCandidates)) {
    const pair = outputCandidates.find(([entryPath]) => entryPath === name);
    const reason = /cheat/i.test(name) ? '파일 이름에 치트 표식이 있습니다' : `내용에 치트 표식(${cheatMarks.source})이 있습니다`;
    const match = pair && pair[1].match(cheatMarks);
    const line = match && match.index !== undefined ? lineOfIndex(pair[1], match.index) : undefined;
    violations.push({
      check: 'cheat-free',
      file: name,
      line,
      message: `정식 앱 코드·산출물에 치트 오염: ${reason}.`,
    });
  }

  for (const line of cheatCallers(callerCandidates)) {
    const space = line.indexOf(' ');
    const file = space >= 0 ? line.slice(0, space) : line;
    const excerpt = space >= 0 ? line.slice(space + 1) : '';
    violations.push({
      check: 'cheat-free',
      file,
      message: `정식 게임 코드에서 치트를 참조합니다: ${excerpt}`,
    });
  }

  return violations;
}

/** (3) SOURCE-INDEX.md 보호 원본 변경·삭제·해시 불일치 검사. */
export function checkProtectedOriginals(entries, protectedMap, getBlob, options = {}) {
  const { allowUnchangedFiles = false, headProtectedMap = null } = options;
  const violations = [];

  if (headProtectedMap) {
    for (const [origPath, origHash] of headProtectedMap) {
      if (!protectedMap.has(origPath)) {
        violations.push({
          check: 'protected-original',
          file: 'SOURCE-INDEX.md',
          message: `보호 원본 항목이 제거되었습니다: ${origPath}`,
        });
      } else if (protectedMap.get(origPath) !== origHash) {
        violations.push({
          check: 'protected-original',
          file: 'SOURCE-INDEX.md',
          message: `보호 원본 해시가 변경되었습니다: ${origPath}`,
        });
      }
    }
  }

  const allProtected = new Map([...(headProtectedMap ?? []), ...protectedMap]);
  if (!allProtected.size) return violations;

  const reported = new Set();
  const reportOnce = (file, message) => {
    const key = `${file}:${message}`;
    if (reported.has(key)) return;
    reported.add(key);
    violations.push({ check: 'protected-original', file, message });
  };

  for (const entry of entries) {
    if (entry.oldPath && entry.kind === 'R' && allProtected.has(entry.oldPath)) {
      reportOnce(entry.oldPath, `보호 원본을 이동하거나 이름을 바꿀 수 없습니다 (-> ${entry.path}).`);
    }

    const expected = allProtected.get(entry.path);
    if (!expected) continue;

    if (entry.kind === 'D') {
      reportOnce(entry.path, '보호 원본을 삭제할 수 없습니다.');
      continue;
    }

    const blob = getBlob(entry.path);
    if (!blob) {
      reportOnce(entry.path, '보호 원본 파일을 읽을 수 없습니다.');
      continue;
    }
    const actual = sha256Hex(blob);
    if (actual !== expected) {
      reportOnce(entry.path, `보호 원본 SHA-256 불일치 (기대 ${expected}, 실제 ${actual}).`);
      continue;
    }

    if (!allowUnchangedFiles && entry.kind !== 'A') {
      reportOnce(entry.path, '보호 원본은 수정할 수 없습니다.');
    }
  }

  return violations;
}

/** (4) 비밀 파일 경로 및 고신뢰 키·개인 키 패턴 검사. 실제 키 값은 출력하지 않는다. */
export function checkSecrets(files) {
  const violations = [];
  for (const file of files) {
    for (const rule of SECRET_PATH_RULES) {
      if (rule.test(file.path)) {
        violations.push({
          check: 'secret-guard',
          file: file.path,
          message: `커밋 금지 파일 경로(${rule.rule})입니다.`,
        });
        break;
      }
    }

    if (file.text === undefined) continue;
    if (SELF_SECRET_EXCLUDED.has(file.path)) continue;
    if (posix.basename(file.path).toLowerCase() === '.env.example') continue;

    for (const rule of SECRET_CONTENT_RULES) {
      const regex = new RegExp(rule.pattern.source, rule.pattern.flags);
      for (const match of file.text.matchAll(regex)) {
        if (rule.checkPlaceholder && isPlaceholderMatch(match[0])) continue;
        violations.push({
          check: 'secret-guard',
          file: file.path,
          line: match.index !== undefined ? lineOfIndex(file.text, match.index) : undefined,
          message: `비밀 값 노출 의심(${rule.rule})이 감지되었습니다. 값은 출력하지 않습니다.`,
        });
        break;
      }
    }
  }
  return violations;
}

function runGit(root, args, allowFailure = false) {
  try {
    return execFileSync('git', args, {
      cwd: root,
      maxBuffer: MAX_GIT_BUFFER,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (error) {
    if (allowFailure) return null;
    throw error;
  }
}

function resolveRepoRoot(fallback = process.cwd()) {
  const out = runGit(fallback, ['rev-parse', '--show-toplevel'], true);
  return out ? out.toString('utf8').trim() : resolve(fallback);
}

/** `git cat-file --batch` 한 번으로 여러 git 개체의 바이트를 읽는다. */
function batchReadGitBlobs(root, specs) {
  const unique = [...new Set(specs)];
  const results = new Map();
  if (!unique.length) return results;

  const input = Buffer.from(unique.join('\n') + '\n', 'utf8');
  const proc = spawnSync('git', ['cat-file', '--batch'], {
    cwd: root,
    input,
    maxBuffer: 64 * 1024 * 1024,
  });
  if (proc.status !== 0 || !proc.stdout) return results;

  const buf = proc.stdout;
  let offset = 0;
  for (const spec of unique) {
    const nl = buf.indexOf(0x0a, offset);
    if (nl < 0) break;
    const header = buf.toString('utf8', offset, nl);
    offset = nl + 1;
    if (header.endsWith(' missing')) continue;
    const parts = header.split(' ');
    if (parts.length < 3) continue;
    const size = Number(parts[2]);
    if (!Number.isFinite(size) || size < 0) continue;
    const type = parts[1];
    const body = buf.subarray(offset, offset + size);
    offset += size + 1; // trailing newline
    if (type === 'blob') results.set(spec, body);
  }
  return results;
}

function resolvePushBase(root) {
  for (const ref of ['@{u}', 'origin/develop']) {
    const ok = runGit(root, ['rev-parse', '--verify', '--quiet', ref], true);
    if (ok && ok.toString('utf8').trim()) return ref;
  }
  const develop = runGit(root, ['rev-parse', '--verify', '--quiet', 'develop'], true);
  const head = runGit(root, ['rev-parse', '--verify', '--quiet', 'HEAD'], true);
  if (develop && head && develop.toString('utf8').trim() !== head.toString('utf8').trim()) {
    return 'develop';
  }
  return null;
}

function needsContent(path, protectedPaths) {
  if (protectedPaths.has(path)) return true;
  if (isFrustumTarget(path)) return true;
  if (isCheatOutputTarget(path) && CHEAT_OUTPUT_EXT.test(path)) return true;
  if (isCheatCallerTarget(path)) return true;
  if (SELF_SECRET_EXCLUDED.has(path)) return false;
  if (posix.basename(path).toLowerCase() === '.env.example') return false;
  // 바이너리 정적 파일은 비밀 문자열 스캔에서 건너뛰어 속도를 유지한다.
  if (/\.(?:png|jpe?g|webp|gif|ico|avif|woff2?|ttf|otf|mp[34]|wav|ogg|m4a|glb|gltf|ktx2|dds|pbf|mvt|gz|zip|tar|pdf|sqlite|db|bin)$/i.test(path)) {
    return false;
  }
  return true;
}

/** 검사 모드와 옵션을 받아 4가지 정적 검사를 실행한다. */
export async function runFastCheck({
  root = resolveRepoRoot(),
  mode = 'auto',
  files = null,
} = {}) {
  const startedAt = performance.now();
  let effectiveMode = mode;
  let entries = [];
  let blobPrefix = null; // null = working tree, '' = index (:<path>), 'HEAD' = HEAD:<path>
  let allowUnchangedFiles = false;
  let baseRef = null;

  if (files && files.length) {
    effectiveMode = 'files';
    allowUnchangedFiles = true;
    entries = files.map(rawPath => {
      const normalized = normalizePath(rawPath);
      const exists = existsSync(resolve(root, normalized));
      return { status: exists ? 'M' : 'D', kind: exists ? 'M' : 'D', path: normalized };
    });
  } else if (mode === 'staged') {
    effectiveMode = 'staged';
    blobPrefix = '';
    const out = runGit(root, ['diff', '--cached', '--name-status', '-z']);
    entries = parseNameStatusZ(out);
  } else if (mode === 'push') {
    effectiveMode = 'push';
    blobPrefix = 'HEAD';
    baseRef = resolvePushBase(root);
    if (baseRef) {
      let out = runGit(root, ['diff', '--name-status', '-z', `${baseRef}...HEAD`], true);
      if (!out) out = runGit(root, ['diff', '--name-status', '-z', baseRef, 'HEAD'], true);
      if (out) entries = parseNameStatusZ(out);
    }
  } else {
    const stagedOut = runGit(root, ['diff', '--cached', '--name-status', '-z'], true);
    const stagedEntries = stagedOut ? parseNameStatusZ(stagedOut) : [];
    if (stagedEntries.length) {
      effectiveMode = 'staged';
      blobPrefix = '';
      entries = stagedEntries;
    } else {
      effectiveMode = 'working';
      blobPrefix = null;
      const statusOut = runGit(root, ['status', '--porcelain=v1', '-z'], true);
      entries = statusOut ? parsePorcelainZ(statusOut) : [];
    }
  }

  const headExists = Boolean(runGit(root, ['rev-parse', '--verify', '--quiet', 'HEAD'], true));
  const sourceIndexTouched = entries.some(entry => entry.path === 'SOURCE-INDEX.md');
  const gitSpecs = [];
  if (blobPrefix !== null) {
    if (sourceIndexTouched || headExists) {
      if (sourceIndexTouched) gitSpecs.push(`${blobPrefix}:SOURCE-INDEX.md`);
      if (headExists && sourceIndexTouched) gitSpecs.push('HEAD:SOURCE-INDEX.md');
    }
  } else if (headExists && sourceIndexTouched) {
    gitSpecs.push('HEAD:SOURCE-INDEX.md');
  }

  const diskRead = path => {
    const full = resolve(root, path);
    if (!existsSync(full)) return null;
    try {
      return readFileSync(full);
    } catch {
      return null;
    }
  };

  let prelimProtected = new Map();
  let headProtected = null;
  if (sourceIndexTouched) {
    const preBlobs = batchReadGitBlobs(root, gitSpecs);
    const currentIndexBuf = blobPrefix !== null ? preBlobs.get(`${blobPrefix}:SOURCE-INDEX.md`) : diskRead('SOURCE-INDEX.md');
    if (currentIndexBuf) prelimProtected = parseSourceIndex(currentIndexBuf.toString('utf8'));
    if (headExists) {
      const headIndexBuf = preBlobs.get('HEAD:SOURCE-INDEX.md');
      if (headIndexBuf) headProtected = parseSourceIndex(headIndexBuf.toString('utf8'));
    }
  } else {
    const indexBuf = diskRead('SOURCE-INDEX.md');
    if (indexBuf) prelimProtected = parseSourceIndex(indexBuf.toString('utf8'));
  }

  const allProtectedPaths = new Set([...prelimProtected.keys(), ...(headProtected ? headProtected.keys() : [])]);

  const contentPaths = entries
    .filter(entry => entry.kind !== 'D' && needsContent(entry.path, allProtectedPaths))
    .map(entry => entry.path);

  const blobMap = new Map();
  if (blobPrefix !== null) {
    const specs = contentPaths.map(path => `${blobPrefix}:${path}`);
    const fetched = batchReadGitBlobs(root, specs);
    for (const path of contentPaths) {
      const body = fetched.get(`${blobPrefix}:${path}`);
      if (body !== undefined) blobMap.set(path, body);
    }
  } else {
    for (const path of contentPaths) {
      const body = diskRead(path);
      if (body !== null) blobMap.set(path, body);
    }
  }

  const getBlob = path => blobMap.get(path) ?? null;

  const inspectableFiles = entries
    .filter(entry => entry.kind !== 'D')
    .map(entry => {
      const buf = getBlob(entry.path);
      const canReadText = buf !== null && buf.length <= MAX_TEXT_BYTES && !isBinaryBuffer(buf);
      return {
        path: entry.path,
        text: canReadText ? buf.toString('utf8') : undefined,
      };
    });

  const [frustumViolations] = await Promise.all([
    checkFrustum(inspectableFiles),
  ]);
  const cheatViolations = checkCheat(inspectableFiles);
  const protectedViolations = checkProtectedOriginals(entries, prelimProtected, getBlob, {
    allowUnchangedFiles,
    headProtectedMap: headProtected,
  });
  const secretViolations = checkSecrets(inspectableFiles);

  const violations = [
    ...frustumViolations,
    ...cheatViolations,
    ...protectedViolations,
    ...secretViolations,
  ];
  const elapsedMs = Math.round(performance.now() - startedAt);
  return {
    ok: violations.length === 0,
    mode: effectiveMode,
    baseRef,
    checkedFiles: entries.length,
    elapsedMs,
    violations,
  };
}

function formatReport(result) {
  if (result.ok) {
    const scope = result.mode === 'push' && !result.baseRef
      ? '비교 기준 브랜치 없음(건너뜀)'
      : `${result.checkedFiles}개 파일`;
    return `fast-commit 통과 (${result.mode}, ${scope}, ${result.elapsedMs}ms)`;
  }
  const lines = [
    `fast-commit 실패: ${result.violations.length}건 (${result.mode}, ${result.checkedFiles}개 파일, ${result.elapsedMs}ms)`,
  ];
  for (const item of result.violations) {
    const loc = item.line ? (item.column ? `:${item.line}:${item.column}` : `:${item.line}`) : '';
    lines.push(`  [${item.check}] ${item.file}${loc} — ${item.message}`);
  }
  return lines.join('\n');
}

function parseCliArgs(argv) {
  let mode = 'auto';
  const files = [];
  let root;
  for (const arg of argv) {
    if (arg === '--staged') mode = 'staged';
    else if (arg === '--push') mode = 'push';
    else if (arg.startsWith('--files=')) {
      const list = arg.slice('--files='.length).split(',').map(item => item.trim()).filter(Boolean);
      files.push(...list);
    } else if (arg.startsWith('--root=')) {
      root = resolve(arg.slice('--root='.length));
    } else if (arg === '--help' || arg === '-h') {
      return { help: true };
    }
  }
  return { mode, files: files.length ? files : null, root };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = parseCliArgs(process.argv.slice(2));
  if (args.help) {
    console.log('사용법: node verification/check-fast-commit.mjs [--staged | --push | --files=a,b] [--root=<경로>]');
    process.exit(0);
  }
  const result = await runFastCheck({ mode: args.mode, files: args.files, root: args.root });
  if (result.ok) {
    console.log(formatReport(result));
  } else {
    console.error(formatReport(result));
    process.exitCode = 1;
  }
}
