// 정본: [자치구 화면](../../../../WEB-ARCHITECTURE-CANON.md#자치구-화면)
// 만든 화면을 R2에 올리고 공개 주소에서 다시 받아 맞는지 본다. 화면마다 따로 완결되어, 중간에 끊겨도 나머지는 앞서 올린 화면으로 열린다.
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { createR2Client, r2ConfigFromEnv } from './r2-s3.mjs';

const types = { html: 'text/html; charset=utf-8', json: 'application/json', xml: 'application/xml' };
const wrangler = process.env.LQ_WRANGLER ?? join(homedir(), '.local/share/lq-wrangler/node_modules/.bin/wrangler');
const UPLOAD_POOL = 5;

function run(args, folder) {
  return new Promise((done, failed) => {
    const child = spawn(wrangler, args, { cwd: folder, stdio: ['ignore', 'pipe', 'pipe'] });
    let said = '';
    for (const stream of [child.stdout, child.stderr]) stream.on('data', part => { said += part; });
    child.on('error', failed);
    child.on('close', code => code === 0 ? done(said) : failed(new Error('올리지 못함: ' + said.trim().slice(-400))));
  });
}

function contentTypeOf(path) {
  for (const [kind, type] of Object.entries(types)) {
    if (path.endsWith('.' + kind)) return type;
  }
  return null;
}

/** `files` 는 주소와 글, `where` 는 `--remote` 또는 로컬 확인의 `--local --persist-to <폴더>` 다. */
export async function upload(files, folder, { bucket = 'locationquest-maps', where = ['--remote'], r2Client, env = process.env } = {}) {
  const isRemote = where.includes('--remote') && !where.includes('--local');
  const client = r2Client ?? (isRemote ? (() => {
    const cfg = r2ConfigFromEnv(env);
    return cfg ? createR2Client(cfg) : null;
  })() : null);

  if (client && isRemote) {
    const queue = [];
    for (const [path, text] of files) {
      const contentType = contentTypeOf(path);
      if (!contentType) continue;
      queue.push({ key: 'districts' + path, text, contentType });
    }
    const workers = Math.min(UPLOAD_POOL, queue.length);
    await Promise.all(Array.from({ length: workers }, async () => {
      for (let item; (item = queue.shift());) {
        await client.putObject(bucket, item.key, item.text, { contentType: item.contentType });
      }
    }));
    return { uploaded: files.size, transport: 'r2-s3' };
  }

  for (const [kind, type] of Object.entries(types)) {
    const list = [];
    for (const [path, text] of files) {
      if (!path.endsWith('.' + kind)) continue;
      const file = join(folder, 'districts' + path);
      await mkdir(dirname(file), { recursive: true }); await writeFile(file, text);
      list.push({ key: 'districts' + path, file });
    }
    if (!list.length) continue;
    const plan = join(folder, `upload-${kind}.json`);
    await writeFile(plan, JSON.stringify(list));
    await run(['r2', 'bulk', 'put', bucket, '--filename', plan, '--content-type', type, '--force', ...where], folder);
  }
  return { uploaded: files.size, transport: 'wrangler' };
}

/** 공개 주소의 글이 만든 글과 다른 곳을 준다. 첫 화면과 언어마다 한 장, 지도의 목록, 사이트맵을 본다. */
export async function differs(files, origin, get = fetch) {
  const wanted = [...files.keys()].filter(path => /\/seoul\.html$|\/jongno\.html$|^\/seoul-events\//u.test(path)), wrong = [];
  for (const path of wanted) {
    const answer = await get(origin + path.replace(/\.html$/u, '') + '?check=' + Date.now(), { signal: AbortSignal.timeout(20_000) }).catch(error => ({ status: error.message }));
    if (answer.status !== 200 || await answer.text() !== files.get(path)) wrong.push(`${path} ${answer.status}`);
  }
  return wrong;
}
