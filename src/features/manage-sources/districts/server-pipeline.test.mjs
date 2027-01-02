import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { sendAlert } from './alert.mjs';
import { open } from './daily.mjs';
import { at, detail, post } from './fixture.test.mjs';
import { backupState, commitState, pullFeeds, pullState, pushFeeds } from './state-sync.mjs';
import { openStore } from './store.mjs';

const FAKE_GEMINI_KEY = ['AIza', 'SyFakeServerPipelineKey1234567890abcd'].join('');

function createMemoryR2() {
  const store = new Map();
  let seq = 0;
  const fullKey = (bucket, key) => `${bucket}/${key}`;
  return {
    store,
    async getObject(bucket, key) {
      const item = store.get(fullKey(bucket, key));
      if (!item) return { ok: false, status: 404, notFound: true };
      return { ok: true, status: 200, body: Buffer.from(item.body), etag: item.etag, contentType: item.contentType, contentLength: item.body.length };
    },
    async headObject(bucket, key) {
      const item = store.get(fullKey(bucket, key));
      if (!item) return { ok: false, status: 404, exists: false, notFound: true };
      return { ok: true, status: 200, exists: true, etag: item.etag, contentType: item.contentType, contentLength: item.body.length };
    },
    async putObject(bucket, key, body, { contentType, ifNoneMatch, ifMatch } = {}) {
      const k = fullKey(bucket, key);
      const existing = store.get(k);
      if (ifNoneMatch === '*' && existing) return { ok: false, status: 412, preconditionFailed: true };
      if (ifMatch && (!existing || existing.etag !== ifMatch)) return { ok: false, status: 412, preconditionFailed: true };
      const buf = Buffer.isBuffer(body) ? Buffer.from(body) : Buffer.from(body);
      const etag = `"etag-${++seq}-${createHash('sha256').update(buf).digest('hex').slice(0, 8)}"`;
      store.set(k, { body: buf, etag, contentType });
      return { ok: true, status: 200, etag };
    },
    async deleteObject(bucket, key) {
      const existed = store.delete(fullKey(bucket, key));
      return { ok: true, status: existed ? 204 : 404, notFound: !existed };
    },
    async listObjectsV2(bucket, { prefix = '' } = {}) {
      const head = `${bucket}/${prefix}`;
      const objects = [];
      for (const [k, v] of store.entries()) {
        if (!k.startsWith(head)) continue;
        objects.push({ key: k.slice(bucket.length + 1), size: v.body.length, etag: v.etag.replace(/^"|"$/gu, '') });
      }
      objects.sort((a, b) => a.key.localeCompare(b.key));
      return { ok: true, objects };
    },
  };
}

const seoulEventRows = [
  {
    codename: '전시/미술',
    guname: '종로구',
    title: '서울 겨울 특별전',
    place: '종로구립미술관',
    use_fee: '무료',
    org_link: 'https://example.org/seoul-winter',
    hmpg_addr: 'https://culture.seoul.go.kr/culture/culture/cultureEvent/view.do?cultcode=90001',
    strtdate: Date.parse('2026-12-20T00:00:00Z'),
    end_date: Date.parse('2027-02-28T00:00:00Z'),
    is_free: '무료',
    lat: '37.5720',
    lot: '126.9800',
  },
  {
    codename: '콘서트',
    guname: '중구',
    title: '서울 신년 음악회',
    place: '정동극장',
    use_fee: '무료',
    org_link: 'https://example.org/seoul-concert',
    hmpg_addr: 'https://culture.seoul.go.kr/culture/culture/cultureEvent/view.do?cultcode=90002',
    strtdate: Date.parse('2026-12-25T00:00:00Z'),
    end_date: Date.parse('2027-01-31T00:00:00Z'),
    is_free: '무료',
    lat: '37.5658',
    lot: '126.9735',
  },
];

const sightRows = [
  {
    post_sn: '101',
    lang_code_id: 'ko',
    post_sj: '경복궁',
    address: '서울특별시 종로구 사직로 161',
    new_address: '서울특별시 종로구 사직로 161',
    cmmn_use_time: '09:00 ~ 18:00',
    cmmn_rstde: '화요일',
    subway_info: '3호선 경복궁역 5번 출구',
    post_url: 'https://korean.visitseoul.net/attractions/gyeongbokgung/KOP000101',
  },
  {
    post_sn: '102',
    lang_code_id: 'en',
    post_sj: 'Gyeongbokgung Palace',
    address: '161 Sajik-ro, Jongno-gu, Seoul',
    new_address: '161 Sajik-ro, Jongno-gu, Seoul',
    cmmn_use_time: '09:00 - 18:00',
    cmmn_rstde: 'Tuesdays',
    subway_info: 'Line 3 Gyeongbokgung Station Exit 5',
    post_url: 'https://english.visitseoul.net/attractions/gyeongbokgung/ENP000101',
  },
  {
    post_sn: '103',
    lang_code_id: 'ja',
    post_sj: '景福宮',
    address: 'ソウル特別市鍾路区社稷路161',
    new_address: 'ソウル特別市鍾路区社稷路161',
    cmmn_use_time: '09:00 - 18:00',
    cmmn_rstde: '火曜日',
    subway_info: '地下鉄3号線景福宮駅5番出口',
    post_url: 'https://japanese.visitseoul.net/attractions/gyeongbokgung/JPP000101',
  },
  {
    post_sn: '201',
    lang_code_id: 'ko',
    post_sj: '덕수궁',
    address: '서울특별시 중구 세종대로 99',
    new_address: '서울특별시 중구 세종대로 99',
    cmmn_use_time: '09:00 ~ 21:00',
    cmmn_rstde: '월요일',
    subway_info: '1호선 시청역 2번 출구',
    post_url: 'https://korean.visitseoul.net/attractions/deoksugung/KOP000201',
  },
  {
    post_sn: '202',
    lang_code_id: 'en',
    post_sj: 'Deoksugung Palace',
    address: '99 Sejong-daero, Jung-gu, Seoul',
    new_address: '99 Sejong-daero, Jung-gu, Seoul',
    cmmn_use_time: '09:00 - 21:00',
    cmmn_rstde: 'Mondays',
    subway_info: 'Line 1 City Hall Station Exit 2',
    post_url: 'https://english.visitseoul.net/attractions/deoksugung/ENP000201',
  },
  {
    post_sn: '203',
    lang_code_id: 'ja',
    post_sj: '徳寿宮',
    address: 'ソウル特別市中区世宗大路99',
    new_address: 'ソウル特別市中区世宗大路99',
    cmmn_use_time: '09:00 - 21:00',
    cmmn_rstde: '月曜日',
    subway_info: '地下鉄1号線市庁駅2番出口',
    post_url: 'https://japanese.visitseoul.net/attractions/deoksugung/JPP000201',
  },
];

test('게시 상태에 한국 날짜 기준 Gemini 사용량과 출처별 실패를 기록한다', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'lq-districts-status-'));
  let clock = at('2026-12-29');
  const store = openStore(':memory:', { now: () => clock });
  t.after(async () => { store.close(); await rm(dir, { recursive: true, force: true }); });
  const feed = (id, name, read) => ({
    id, name, read, list: `https://example.test/${id}`,
    save: rows => writeFile(join(dir, `${id}.json`), JSON.stringify(rows)),
  });
  const desk = await open(dir, {
    store, only: ['yongsan'], dry: true, most: 0, tell() {}, visit: () => ({}),
    feeds: [
      feed('OA-15486', '서울시 문화행사 정보', () => seoulEventRows),
      feed('OA-21050', '서울시 관광명소', () => sightRows),
      feed('test-feed', '시험 자료', () => clock === at('2026-12-29') ? [{}] : []),
    ],
  });
  const status = async () => JSON.parse(await readFile(join(dir, 'status.json'), 'utf8'));
  assert.equal(await desk.jobs.collect(), true);
  await desk.jobs.publish();
  assert.deepEqual((await status()).ai, {
    day: '2026-12-29', calls: 0, inputTokens: 0, outputTokens: 0, totalTokens: 0, costUsd: 0, model: null,
  });

  const usage = { provider: 'gemini', model: 'gemini-2.5-flash', inputHash: 'fixture', status: 'ok', inputTokens: 120, outputTokens: 30, estimatedCostUsd: 0.000125 };
  store.aiCalls.record({ ...usage, day: '2026-12-29' });
  clock = at('2026-12-30');
  store.aiCalls.record({ ...usage, day: '2026-12-30' });
  store.aiCalls.record({ ...usage, day: '2026-12-30', model: 'gemini-3.5-flash-lite', status: 'failed', outputTokens: null });
  assert.equal(await desk.jobs.collect(), false);
  await desk.jobs.publish();

  const published = await status();
  assert.equal(published.translated.calls, 0);
  assert.deepEqual(published.ai, {
    day: '2026-12-30', calls: 2, inputTokens: 240, outputTokens: 30, totalTokens: 270, costUsd: 0.00025, model: 'gemini-3.5-flash-lite',
  });
  assert.deepEqual(published.sources['test-feed'], {
    name: '시험 자료', checked: '2026-12-30', fresh: '2026-12-29', failed: '직전 1건에서 0건으로 줄어듦 (1건)', listed: 1, open: 0,
  });
});

test('서버 파이프라인 종단간 흐름: collect → R2 상태 동기화 → Gemini 번역·R2 직접 게시 → out/ 없는 search → backup → check 웹훅 알림', async () => {
  const prevServerMode = process.env.LQ_SERVER_MODE;
  process.env.LQ_SERVER_MODE = '1';
  const dir1 = await mkdtemp(join(tmpdir(), 'lq-e2e-1-'));
  const dir2 = await mkdtemp(join(tmpdir(), 'lq-e2e-2-'));
  const r2 = createMemoryR2();
  const stateBucket = 'locationquest-districts-state';
  const publicBucket = 'locationquest-maps';

  let clock = at('2026-12-30', 3);
  const alerts = [];
  let geminiCalls = 0;

  const geminiFetcher = async (_url, init) => {
    geminiCalls++;
    assert.equal(init.headers['x-goog-api-key'], FAKE_GEMINI_KEY);
    assert.equal(init.redirect, 'error');
    const body = JSON.parse(init.body);
    const items = JSON.parse(body.contents[0].parts[0].text);
    const required = body.generationConfig.responseSchema.items.required;
    const translated = items.map(text => {
      const nums = (text.match(/\d+/gu) ?? []).join(' ');
      const suffix = nums ? ' ' + nums : '';
      return Object.fromEntries(required.map(lang => [
        lang,
        lang === 'ja' ? `展示${suffix}` : lang === 'de' ? `Ausstellung${suffix}` : `Exhibition${suffix}`,
      ]));
    });
    return new Response(JSON.stringify({
      candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(translated) }] } }],
      usageMetadata: { promptTokenCount: 150, candidatesTokenCount: 90 },
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  };

  // 공개 origin 목업: publicBucket의 districts/<path>에서 직접 읽는다.
  const publicGet = async rawUrl => {
    const u = new URL(rawUrl);
    const path = /\.(?:html|json|xml)$/u.test(u.pathname) ? u.pathname : u.pathname + '.html';
    const res = await r2.getObject(publicBucket, 'districts' + path);
    if (res.notFound) return new Response('not found', { status: 404 });
    return new Response(res.body.toString('utf8'), { status: 200 });
  };

  try {
    const store1 = openStore(join(dir1, 'districts.sqlite'), { now: () => clock });
    const feeds = [
      { id: 'OA-15486', name: '서울시 문화행사 정보', list: 'https://example.test/oa15486', read: async () => seoulEventRows, save: rows => writeFile(join(dir1, 'OA-15486.json'), JSON.stringify(rows)) },
      { id: 'OA-21050', name: '서울시 관광명소', list: 'https://example.test/oa21050', read: async () => sightRows, save: rows => writeFile(join(dir1, 'OA-21050.json'), JSON.stringify(rows)) },
    ];
    const desk1 = await open(dir1, {
      store: store1,
      only: 'jongno',
      feeds,
      r2Client: r2,
      geminiFetcher,
      geminiApiKey: FAKE_GEMINI_KEY,
      get: publicGet,
      sleep: async () => {},
      tell: () => {},
      visit: () => ({
        page: async url => {
          if (url.includes('jongno') || url.includes('jfac')) return { text: `<ul>${post(1, '종로 겨울 음악회')}</ul>`, status: 200 };
          return { text: detail('종로 겨울 음악회', '2026.12.25 ~ 2027.01.20'), status: 200 };
        },
      }),
    });

    // 1. collect 실행
    await desk1.jobs.collect();
    // 2. publish 실행 (Gemini HTTPS 번역 + r2-s3 직접 업로드, wrangler 없음)
    clock = at('2026-12-30', 4);
    const pubOk = await desk1.jobs.publish();
    assert.equal(pubOk, true);
    assert.ok(geminiCalls >= 1, 'Gemini HTTPS API가 호출되어야 함');
    assert.ok(store1.aiCalls.dailyUsage('2026-12-30').calls >= 1, 'ai_calls 원장에 기록되어야 함');

    // 공개 R2 버킷에 화면과 health.json·map.json이 직접 올라갔는지 확인
    const uploadedHome = await r2.getObject(publicBucket, 'districts/ko/seoul.html');
    const uploadedMap = await r2.getObject(publicBucket, 'districts/seoul-events/map.json');
    const uploadedHealth = await r2.getObject(publicBucket, 'districts/seoul-events/health.json');
    assert.equal(uploadedHome.ok, true);
    assert.equal(uploadedMap.ok, true);
    for (const name of ['reader-directory.json', 'reader-index.json']) {
      const reader = await r2.getObject(publicBucket, 'districts/seoul-events/' + name);
      assert.equal(reader.ok, true, name);
      assert.ok(JSON.parse(reader.body).origin, name);
    }
    assert.equal(uploadedHealth.ok, true);
    const uploadedStatus = await r2.getObject(publicBucket, 'districts/status.json');
    assert.equal(uploadedStatus.ok, true);
    assert.deepEqual(JSON.parse(uploadedStatus.body).ai, { day: '2026-12-30', ...store1.aiCalls.dailyUsage('2026-12-30') });
    desk1.close();

    // 3. R2 비공개 상태 커밋 + 피드 업로드
    await commitState(r2, stateBucket, dir1, { now: () => clock });
    await pushFeeds(r2, stateBucket, dir1);

    // 4. 깨끗한 새 서버 실행기(dir2, out/ 폴더 없음!)에서 state pull + search + backup 실행
    await pullState(r2, stateBucket, dir2, { includeAddressBook: false });
    await pullFeeds(r2, stateBucket, dir2);

    const store2 = openStore(join(dir2, 'districts.sqlite'), { now: () => clock });
    const desk2 = await open(dir2, {
      store: store2,
      feeds: [],
      r2Client: r2,
      get: publicGet,
      sleep: async () => {},
      tell: () => {},
      sendAlert: async payload => { alerts.push(payload); return { sent: true, status: 200 }; },
    });

    // out/ 폴더가 없어도 store에서 예상 파일을 메모리 재구성해 search가 통과한다.
    const searchOk = await desk2.jobs.search();
    assert.equal(searchOk, true);

    // backup 실행 + R2 주간 백업 검증
    const backupOk = await desk2.jobs.backup();
    assert.equal(backupOk, true);
    desk2.close();

    const r2Backup = await backupState(r2, stateBucket, dir2, { day: '2026-12-30' });
    assert.equal(r2Backup.gzKey, 'backups/districts-2026-12-30.sqlite.gz');

    // 5. 상태가 불량할 때 check가 서버 알림(sendAlert)을 호출한다.
    clock = at('2026-12-31', 7);
    const store3 = openStore(join(dir2, 'districts.sqlite'), { now: () => clock });
    const desk3 = await open(dir2, {
      store: store3,
      feeds: [],
      r2Client: r2,
      sleep: async () => {},
      tell: () => {},
      sendAlert: async payload => { alerts.push(payload); return { sent: true, status: 200 }; },
    });
    const checkOk = await desk3.jobs.check();
    assert.equal(checkOk, false);
    assert.equal(alerts.length, 1);
    assert.equal(alerts[0].title, 'LocationQuest 자치구 소식');
    desk3.close();
  } finally {
    if (prevServerMode === undefined) delete process.env.LQ_SERVER_MODE;
    else process.env.LQ_SERVER_MODE = prevServerMode;
    await rm(dir1, { recursive: true, force: true });
    await rm(dir2, { recursive: true, force: true });
  }
});

test('alert.mjs는 종류별 포맷·Bearer 인증·비밀 마스킹·미설정/오류 비예외 처리를 지킨다', async () => {
  // 미설정 시 안전하게 반환
  assert.deepEqual(await sendAlert({ title: 't', body: 'b' }, { url: '' }), { sent: false, reason: 'unconfigured' });

  // 포맷별 확인
  for (const kind of ['generic', 'slack', 'discord', 'ntfy']) {
    const seen = [];
    const res = await sendAlert(
      { title: '장애', body: '수집 실패', dedupeKey: 'k1', level: 'error' },
      {
        url: 'https://hooks.example.test/notify',
        kind,
        token: 'SECRET_BEARER_TOKEN_XYZ',
        fetcher: async (url, init) => { seen.push({ url, init }); return new Response('ok', { status: 200 }); },
      },
    );
    assert.equal(res.sent, true);
    assert.equal(seen[0].init.redirect, 'error');
    assert.equal(seen[0].init.headers.authorization, 'Bearer SECRET_BEARER_TOKEN_XYZ');
  }

  // 실패 시 예외를 던지지 않고 토큰을 로그에서 가린다
  const logs = [];
  const failed = await sendAlert(
    { title: '장애', body: '내용' },
    {
      url: 'https://hooks.example.test/notify',
      token: 'SECRET_BEARER_TOKEN_XYZ',
      tell: line => logs.push(line),
      fetcher: async () => { throw new Error('boom SECRET_BEARER_TOKEN_XYZ'); },
    },
  );
  assert.equal(failed.sent, false);
  assert.equal(failed.reason.includes('SECRET_BEARER_TOKEN_XYZ'), false);
  assert.equal(logs[0].includes('SECRET_BEARER_TOKEN_XYZ'), false);
});
