// run이 부르는 입구 넷(설계 21.1, 21.2, 22절): assign, empty, fix, apply. 입출력 모양은 run의 workqueue.py와 runner.py를 따른다.
import { closeSync, openSync, readSync, createReadStream, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createGunzip } from 'node:zlib';
import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { callClaude, CallError } from './claude.mjs';
import { F, OUT, REPO, locate } from './paths.mjs';
import { assignPrompt, emptyFindPrompt, emptyReadPrompt } from './prompts.mjs';
import { ASSIGN, EMPTY, EMPTY_FIND } from './schemas.mjs';
import { readGz, readJson } from './subject.mjs';
import { hash12, loadContract, writeAutoPub, writeRoundPub } from './localpub.mjs';

const put = (dir, name, body) => { const folder = join(OUT, dir); mkdirSync(folder, { recursive: true }); const file = join(folder, name); writeFileSync(file, JSON.stringify(body, null, 1)); return file; };

// ---------------------------------------------------------------- assign
/** 글자 자료의 앞부분을 샘플 파일로 쓴다(바이너리나 너무 큰 파일은 앞 4KB만, 못 읽으면 빈 글자). */
function sampleOf(root, rel) {
  const path = join(root, rel);
  try {
    if (!existsSync(path)) return null;
    if (statSync(path).isDirectory()) return { dir: readdirSync(path).slice(0, 20) };
    const fd = openSync(path, 'r'), head = Buffer.alloc(4096), got = readSync(fd, head, 0, 4096, 0); closeSync(fd); head.fill(0, got);
    // 압축 파일(zip, 확장자가 .bin인 zip 포함): 안의 이름 목록과 글자 파일 하나의 앞부분을 풀어 보인다.
    if (head[0] === 0x50 && head[1] === 0x4b) {
      const script = `
import sys, zipfile
z = zipfile.ZipFile(sys.argv[1])
def fix(n):
    try: return n.encode('cp437').decode('cp949')
    except Exception: return n
infos = z.infolist()
names = [fix(i.filename) for i in infos]
pick = next((i for i, n in zip(infos, names) if n.lower().endswith(('.csv', '.txt', '.tsv', '.json'))), None) or next((i for i, n in zip(infos, names) if n.lower().endswith('.dbf')), None)
print('압축 파일 안의 이름(%d개 가운데 앞 20): %s' % (len(names), ', '.join(names[:20])))
if pick:
    raw = z.open(pick).read(3000)
    try: body = raw.decode('utf-8-sig')
    except UnicodeDecodeError: body = raw.decode('cp949', 'replace')
    print('--- %s의 앞부분 ---' % fix(pick.filename)); print(body)
else: print('(글자 파일 없음)')
`;
      return { text: execFileSync('python3', ['-c', script, path], { encoding: 'utf8', maxBuffer: 8e6 }) };
    }
    const text = new TextDecoder('utf-8', { fatal: false }).decode(head);
    return /\0/.test(text) ? { binary: true, name: rel } : { text };
  } catch { return null; }
}

/** 등록부의 `match`(캐시 기준 정규식)에 맞는 첫 파일의 앞부분. 정규식 앞의 글자 그대로인 부분을 시작 폴더로 두고 깊이 3까지 찾는다. */
function firstMatch(pattern) {
  const base = join(F, '..', '..'), literal = pattern.replace(/^\^/, '').split(/[\\()|[\]$*+?]/)[0], start = join(base, literal.includes('/') ? literal.slice(0, literal.lastIndexOf('/')) : '');
  const re = new RegExp(pattern);
  const walk = (dir, depth) => {
    let names = [];
    try { names = readdirSync(dir, { withFileTypes: true }); } catch { return null; }
    for (const entry of names) {
      const full = join(dir, entry.name), rel = full.slice(base.length + 1);
      if (re.test(rel) || re.test(rel + '/')) { const sample = entry.isDirectory() ? walk(full, depth + 1) : { rel, ...(sampleOf(base, rel) ?? {}) }; if (sample) return sample.rel ? sample : { rel, ...sample }; }
      else if (entry.isDirectory() && depth < 3) { const hit = walk(full, depth + 1); if (hit) return hit; }
    }
    return null;
  };
  return walk(start, 0);
}

/** `--assign=<orders.json>` = {orders:[{source, reader, layer, why, reasonGiven, instruction}]} → F/agents/assign/<파일 이름>.json = {assignments:[{source, reader, uses, instruction, seen}]} */
export async function assign({ config, ordersFile, budget }) {
  const { orders } = readJson(ordersFile), registry = readJson(locate('game-map/tools/factory/sources/registry.json').path);
  const groups = Object.fromEntries((registry.groups ?? []).map(group => [group.id, group]));
  const work = join(tmpdir(), `lq-agents-${randomUUID()}`);
  mkdirSync(work, { recursive: true });
  const used = [], files = [], samples = [];
  try {
    orders.forEach((order, n) => {
      const group = groups[order.source] ?? {};
      const sample = firstMatch(group.match ?? '');
      const rel = sample?.rel ?? null;
      samples.push({ source: order.source, file: rel, found: Boolean(sample), kind: sample?.binary ? '바이너리(Read로 못 읽음)' : sample?.text !== undefined ? '글자' : '없음' });
      if (sample?.text) { writeFileSync(join(work, `sample-${n + 1}.txt`), sample.text); files.push({ name: `sample-${n + 1}.txt` }); }
      used.push({ source: order.source, uses: group.uses ?? [], edition: group.edition ?? null, credit: group.credit ?? null });
    });
    const prompt = assignPrompt(config, { orders, registry: used, samples });
    const out = await callClaude({ role: 'assign', model: config.models.assign, schema: ASSIGN, tools: config.tools.assign, prompt: prompt.text, cwd: work, limits: config.limits, budget, label: `assign ${basename(ordersFile)}`, docs: prompt.docs, files, context: { orders: orders.length } });
    const body = { v: 1, from: ordersFile, call: out.id, assignments: out.output.assignments, at: new Date().toISOString() };
    return { file: put('assign', `${basename(ordersFile).replace(/\.json$/, '')}.json`, body), count: body.assignments.length, withUses: body.assignments.filter(a => a.uses.length).length };
  } finally { rmSync(work, { recursive: true, force: true }); }
}

// ---------------------------------------------------------------- empty
const MAGIC = [[0xff, 0xd8, 0xff], [0x89, 0x50, 0x4e, 0x47], [0x52, 0x49, 0x46, 0x46]];
/** 사진 한 장 받기: https만, robots.txt가 막은 주소는 받지 않고, 머리 바이트가 JPEG·PNG·WebP이며 20MB 이하일 때만 쓴다. */
async function downloadImage(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:') return { ok: false, why: 'https가 아니다' };
    try {
      const robots = await fetch(`${u.origin}/robots.txt`, { headers: { 'User-Agent': 'LocationQuestFactory' }, signal: AbortSignal.timeout(15000) });
      if (robots.ok) {
        let applies = false, blocked = false;
        for (const line of (await robots.text()).split('\n')) {
          const [k, ...rest] = line.split('#')[0].split(':'), v = rest.join(':').trim();
          if (/^user-agent$/i.test(k.trim())) applies = v === '*' || /LocationQuestFactory/i.test(v);
          else if (applies && /^disallow$/i.test(k.trim()) && v && u.pathname.startsWith(v)) blocked = true;
        }
        if (blocked) return { ok: false, why: 'robots.txt가 막은 주소' };
      }
    } catch { /* robots.txt를 못 받으면 파일 받기로 간다 */ }
    const res = await fetch(url, { headers: { 'User-Agent': 'LocationQuestFactory/1.0 (Seoul building reference lookup)' }, signal: AbortSignal.timeout(60000) });
    if (!res.ok) return { ok: false, why: `받기 실패 ${res.status}` };
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.length > 20 * 1024 * 1024 || bytes.length < 2000) return { ok: false, why: '크기가 맞지 않다' };
    if (!MAGIC.some(m => m.every((b, i) => bytes[i] === b))) return { ok: false, why: 'JPEG·PNG·WebP가 아니다' };
    return { ok: true, bytes };
  } catch (error) { return { ok: false, why: error.message }; }
}

async function readNdjson(path, keep) {
  const stream = path.endsWith('.gz') ? createReadStream(path).pipe(createGunzip()) : createReadStream(path);
  const out = [];
  for await (const line of createInterface({ input: stream })) if (line.trim()) { const row = JSON.parse(line); if (keep(row)) out.push(row); }
  return out;
}

/**
 * `--empty-tasks=<파일> --step 9|10 --zone Z [--batch N --calls M --parallel P]`: tasks = [{key, tile, item, why}] → F/agents/found/<구역>.json = {found:[{key,item,value,step,evidence}]}.
 * 큰 건물부터, 건물 N채(기본 6)를 한 호출에 묶고, 한 번에 P개(기본 2) 돌리고, 호출은 M번까지.
 * 목록이 없으면 facts의 work.ndjson.gz에서 그 구역의 조각에 든 건물을 큰 순서로 읽는다(`--from-work`).
 */
export async function empty({ config, tasksFile, step, zone, budget, batch = 6, calls = 10, parallel = 2, fromWork = false, tiles = null }) {
  let tasks = [];
  if (tasksFile && existsSync(tasksFile)) tasks = readJson(tasksFile).tasks ?? [];
  else if (fromWork) {
    const rows = await readNdjson(join(F, 'facts/work.ndjson.gz'), row => !tiles || tiles.includes(row.tile));
    tasks = rows.flatMap(row => (row.items ?? []).map(item => ({ key: row.key, tile: row.tile, item, why: '빈 항목', area: row.areaM2, row })));
  }
  const byKey = new Map();
  for (const task of tasks) (byKey.get(task.key) ?? byKey.set(task.key, { key: task.key, tile: task.tile, items: [], area: task.area ?? 0, row: task.row }).get(task.key)).items.push(task.item);
  const found = existsSync(join(OUT, 'found', `${zone}.json`)) ? readJson(join(OUT, 'found', `${zone}.json`)).found : [];
  const done = new Set(found.map(x => `${x.key}|${x.item}`));
  // 건물마다 대조표(이름·주소·층수·중심)를 붙인다. 큰 건물부터.
  const facts = new Map();
  const factsOf = tile => facts.get(tile) ?? facts.set(tile, existsSync(join(F, 'facts', `${tile}.json.gz`)) ? readGz(join(F, 'facts', `${tile}.json.gz`)).buildings : {}).get(tile);
  const list = [...byKey.values()].map(b => {
    const entry = factsOf(b.tile)[b.key] ?? {};
    return { key: b.key, items: b.items.filter(item => !done.has(`${b.key}|${item}`)), areaM2: b.area || entry.id?.areaM2 || 0, name: entry.name?.use ?? b.row?.name ?? null, address: entry.address?.use ?? null, floors: entry.floors?.use ?? b.row?.floors ?? null, center: entry.id?.center ?? b.row?.center ?? null, look: b.row?.look ?? null };
  }).filter(b => b.items.length).sort((a, b) => b.areaM2 - a.areaM2);
  const groups = [];
  for (let i = 0; i < list.length && groups.length < calls; i += batch) groups.push(list.slice(i, i + batch));
  let used = 0, stopped = null;
  const results = [];
  const worker = async () => {
    while (groups.length && !stopped) {
      const buildings = groups.shift();
      const work = join(tmpdir(), `lq-agents-${randomUUID()}`);
      mkdirSync(work, { recursive: true });
      try {
        // 1. 사진 주소를 찾는다(웹 검색·읽기). 글에 값이 직접 적혀 있으면 textFound로 받는다.
        const first = emptyFindPrompt(config, { step, zone, buildings });
        const found1 = await callClaude({ role: 'empty-find', model: config.models['empty-find'], schema: EMPTY_FIND, tools: config.tools['empty-find'], prompt: first.text, cwd: work, limits: config.limits, budget, label: `empty-find ${zone} ${step} ${buildings.length}채`, docs: first.docs, files: [], context: { zone, step, buildings: buildings.length } });
        used++;
        const wanted = new Map(buildings.map(b => [b.key, b]));
        for (const b of found1.output.buildings) for (const t of b.textFound) if (wanted.get(b.key)?.items.includes(t.item) && t.value !== null && t.value !== '') results.push({ key: b.key, item: t.item, value: t.value, step, evidence: `${t.evidence} (글 설명)` });
        // 2. 사진을 받는다(robots.txt, 머리 바이트, 20MB).
        const files = [];
        for (const b of found1.output.buildings) {
          if (!wanted.has(b.key)) continue;
          for (const [n, photo] of b.photos.slice(0, 3).entries()) {
            const got = await downloadImage(photo.imageUrl);
            if (!got.ok) { (results.errors ??= []).push(`${b.key} 사진 ${photo.imageUrl.slice(0, 80)}: ${got.why}`); continue; }
            const name = `p${files.length + 1}.jpg`;
            await sharp(got.bytes).rotate().resize({ width: 1400, height: 1400, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 85 }).toFile(join(work, name));
            files.push({ file: name, key: b.key, url: photo.imageUrl, page: photo.pageUrl, title: photo.title, sha256: createHash('sha256').update(got.bytes).digest('hex') });
          }
        }
        // 3. 받은 사진을 Read로 열어 값을 읽는다(사진 확인과 같은 방식).
        if (files.length) {
          const asked = buildings.filter(b => files.some(f => f.key === b.key)).map(b => ({ key: b.key, items: b.items, name: b.name, address: b.address, floors: b.floors }));
          const second = emptyReadPrompt(config, { step, zone, buildings: asked, files: files.map(({ file, key, title, page }) => ({ file, key, title, page })) });
          const read = await callClaude({ role: 'empty-read', model: config.models['empty-read'], schema: EMPTY, tools: config.tools['empty-read'], prompt: second.text, cwd: work, limits: config.limits, budget, label: `empty-read ${zone} ${step} 사진 ${files.length}장`, docs: second.docs, files: files.map(f => ({ name: f.file, sha256: f.sha256 })), context: { zone, step, photos: files.length, finder: found1.id } });
          used++;
          const byKey = new Map(files.map(f => [f.key, f]));
          results.push(...read.output.found.map(f => ({ ...f, step, evidence: `${f.evidence} (사진 ${byKey.get(f.key)?.url ?? ''})` })));
          results.notFound = [...(results.notFound ?? []), ...read.output.notFound];
        }
        results.photoStats = { ...(results.photoStats ?? {}), downloaded: (results.photoStats?.downloaded ?? 0) + files.length };
      } catch (error) {
        if (error instanceof CallError && ['usage-limit', 'window', 'budget'].includes(error.kind)) stopped = error; else (results.errors ??= []).push(error.message);
      } finally { rmSync(work, { recursive: true, force: true }); }
    }
  };
  await Promise.all(Array.from({ length: Math.min(parallel, 2) }, worker));
  const allowed = new Set(list.flatMap(b => b.items.map(item => `${b.key}|${item}`)));
  const fresh = results.filter(r => allowed.has(`${r.key}|${r.item}`) && r.value !== null && r.value !== '');
  const merged = [...found, ...fresh];
  const file = put('found', `${zone}.json`, { v: 1, zone, found: merged });
  put('empty', `${zone}-${step}.json`, { v: 1, zone, step, at: new Date().toISOString(), buildings: list.length, calls: used, newFound: fresh.length, notFound: results.notFound ?? [], errors: results.errors ?? [], stopped: stopped?.kind ?? null });
  return { file, buildings: list.length, calls: used, newFound: fresh.length, notFound: (results.notFound ?? []).length, stopped: stopped?.kind ?? null, resumeAt: stopped?.resumeAt ?? null };
}

// ---------------------------------------------------------------- fix
/**
 * `--fix=<job>` = {id, name, key, zone, part, afterFix?} → F/agents/fix/<id>.json = {ok, part, why}.
 * recheck 결과(F/agents/recheck/<id>.json)에서 그 부위가 틀린 이유를 읽는다. 코드 모형(지도 모형)은 에이전트가 코드를 고치지 않으므로 고칠 부위와 근거를 담은 작업 지시
 * (F/agents/fix-orders/<id>.json)를 내고 ok:false로 쓴다. 지도 모형이 아닌 건물은 설정 만들기를 그 부위의 이유를 넣어 한 번 돌린다(`runLap`).
 */
export async function fix({ job, inventory, runLap }) {
  const check = existsSync(join(OUT, 'recheck', `${job.id}.json`)) ? readJson(join(OUT, 'recheck', `${job.id}.json`)) : null;
  const wrong = (check?.parts ?? []).filter(p => p.ok === false && (!job.part || p.part === job.part));
  const part = job.part ?? wrong[0]?.part ?? null;
  const entry = inventory?.items.find(item => (job.key && item.keys.includes(job.key)) || item.names.includes(job.name));
  const base = { id: job.id, name: job.name, key: job.key, zone: job.zone, part, reasons: wrong.map(p => ({ part: p.part, why: p.why })), compare: check?.compare ?? null, source: entry?.source ?? entry?.file ?? null, at: new Date().toISOString() };
  if (!part || !wrong.length) return { file: put('fix', `${job.id}.json`, { ok: false, part, why: '다시 검증 결과에 틀린 부위가 없다(recheck 결과가 없거나 모두 맞다)' }), ok: false };
  if (entry && /지도 모형|code/.test(entry.kind ?? '') || (entry?.file && /\.js$/.test(entry.file))) {
    const order = put('fix-orders', `${job.id}.json`, { ...base, kind: 'code', instruction: `${entry.file ?? entry.source}의 ${part}를 사진과 맞게 고친다. 틀린 이유: ${wrong.map(p => p.why).join(' / ')}. 고친 뒤 recheck를 다시 돌려 이 부위가 맞는지 본다.` });
    return { file: put('fix', `${job.id}.json`, { ok: false, part, why: `코드 모형은 고칠 부위와 근거를 담은 작업 지시로 냈다: ${order}`, order }), ok: false, order };
  }
  const result = await runLap(job, wrong);
  return { file: put('fix', `${job.id}.json`, { ok: result.ok, part, why: result.why }), ok: result.ok };
}

// ---------------------------------------------------------------- apply
/**
 * `--apply=<job>` → F/agents/apply/<id>.json = {commit, recorded}. 통과 기록(final/<명소>.json 또는 recheck 결과의 그대로 판정)이 있어야 하고 없으면 거절한다(ok:false, 종료 코드 1).
 * 통과한 설정은 발행 모양 폴더(F/agents/publish/<구역>/ current, tiles/, models/)에 쓴다. commit은 이 실행기가 저장소를 커밋하지 않으므로 null이다.
 */
export async function apply({ job, landmark, zoneTiles, locateBuilding }) {
  const finalFile = landmark ? join(OUT, 'final', `${landmark.id}.json`) : null;
  const check = existsSync(join(OUT, 'recheck', `${job.id}.json`)) ? readJson(join(OUT, 'recheck', `${job.id}.json`)) : null;
  const passed = finalFile && existsSync(finalFile) ? readJson(finalFile) : null;
  const asIs = check && !check.waiting && check.verdictFromParts === '그대로';
  if (!passed && !asIs) return { file: put('apply', `${job.id}.json`, { ok: false, commit: null, recorded: null, rejected: '통과 기록이 없다(final/<명소>.json도, 그대로 판정의 recheck 결과도 없다)' }), ok: false };
  if (!passed) return { file: put('apply', `${job.id}.json`, { ok: true, commit: null, recorded: `recheck/${job.id}.json`, published: null, note: '그대로 쓰는 모형은 발행할 설정이 없다. 판정만 기록한다' }), ok: true };
  const zone = job.zone ?? landmark.zone, tiles = zoneTiles(zone), where = locateBuilding(landmark, tiles);
  const autoPub = await writeAutoPub(zone, tiles);
  const dir = join(OUT, 'publish', zone);
  rmSync(dir, { recursive: true, force: true });
  const models = passed.model ? { [hash12(Buffer.from(JSON.stringify(passed.model)))]: passed.model } : {};
  const override = passed.settings ? { [where.key]: passed.settings } : passed.model ? { [where.key]: { v: 1, model: { id: `parts:${Object.keys(models)[0]}` } } } : {};
  const made = await writeRoundPub({ zone, dir, tile: where.tile, override, models, autoPub });
  return { file: put('apply', `${job.id}.json`, { ok: true, commit: null, recorded: `final/${landmark.id}.json`, published: dir, tile: where.tile, tileHash: made.tileHash }), ok: true, published: dir };
}
