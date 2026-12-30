import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createR2Client, redactSecrets, signRequest } from './r2-s3.mjs';

test('AWS SigV4 공식 S3 테스트 벡터와 결정적으로 일치한다', () => {
  // AWS S3 SigV4 공식 예제(GET /test.txt, 20130524T000000Z, us-east-1)
  const signed = signRequest({
    method: 'GET',
    url: 'https://examplebucket.s3.amazonaws.com/test.txt',
    headers: { range: 'bytes=0-9' },
    body: '',
    accessKeyId: 'AKIAIOSFODNN7EXAMPLE',
    secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
    region: 'us-east-1',
    service: 's3',
    now: new Date('2013-05-24T00:00:00Z'),
  });
  assert.equal(signed.payloadHash, 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  assert.equal(signed.signature, 'f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41');
  assert.equal(
    signed.authorization,
    'AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request, SignedHeaders=host;range;x-amz-content-sha256;x-amz-date, Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41',
  );
});

test('R2 path-style 요청은 region=auto, x-amz-content-sha256, redirect:error를 항상 보낸다', async () => {
  const calls = [];
  const client = createR2Client({
    accountId: 'acc123',
    accessKeyId: 'R2ACCESSKEYEXAMPLE',
    secretAccessKey: 'R2SECRETKEYEXAMPLE9876543210',
    now: () => new Date('2026-12-30T03:17:00Z'),
    sleep: async () => {},
    fetcher: async (url, init) => {
      calls.push({ url, init });
      if (init.method === 'PUT') return new Response(null, { status: 200, headers: { etag: '"e1"' } });
      if (init.method === 'HEAD') return new Response(null, { status: 200, headers: { etag: '"e1"', 'content-length': '5' } });
      if (init.method === 'GET') return new Response('hello', { status: 200, headers: { etag: '"e1"', 'content-type': 'text/plain' } });
      if (init.method === 'DELETE') return new Response(null, { status: 204 });
      return new Response(null, { status: 404 });
    },
  });

  const put = await client.putObject('my-bucket', 'state/file name.json', 'hello', { contentType: 'application/json' });
  assert.equal(put.ok, true);
  assert.equal(put.etag, '"e1"');
  assert.equal(calls[0].url, 'https://acc123.r2.cloudflarestorage.com/my-bucket/state/file%20name.json');
  assert.equal(calls[0].init.redirect, 'error');
  assert.match(calls[0].init.headers.authorization, /\/20261230\/auto\/s3\/aws4_request/u);
  assert.equal(calls[0].init.headers['x-amz-content-sha256'], '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824');

  const head = await client.headObject('my-bucket', 'state/file name.json');
  assert.deepEqual([head.exists, head.contentLength], [true, 5]);

  const got = await client.getObject('my-bucket', 'state/file name.json');
  assert.equal(got.body.toString('utf8'), 'hello');

  const del = await client.deleteObject('my-bucket', 'state/file name.json');
  assert.equal(del.ok, true);
});

test('getObject와 headObject는 identity 인코딩을 요청하고 약한 ETag 접두사를 뗀다', async () => {
  const requests = [];
  const client = createR2Client({
    accountId: 'acc123',
    accessKeyId: 'KEY12345',
    secretAccessKey: 'SECRET1234567890',
    now: () => new Date('2026-12-30T03:17:00Z'),
    fetcher: async (_url, { method, headers }) => {
      requests.push([method, headers['accept-encoding']]);
      return new Response(null, { headers: { etag: 'W/"abc123"' } });
    },
  });

  assert.equal((await client.getObject('b', 'state/manifest.json')).etag, '"abc123"');
  assert.equal((await client.headObject('b', 'state/manifest.json')).etag, '"abc123"');
  assert.deepEqual(requests, [['GET', 'identity'], ['HEAD', 'identity']]);
});

test('putObject는 약한 If-Match 접두사를 뗀 값으로 서명하고 보낸다', async () => {
  const endpoint = 'https://r2.example.test';
  const credentials = { accessKeyId: 'KEY12345', secretAccessKey: 'SECRET1234567890' };
  const now = new Date('2026-12-30T03:17:00Z');
  const etag = '"abc123"';
  let sentHeaders;
  const client = createR2Client({
    accountId: 'acc123',
    ...credentials,
    endpoint,
    now: () => now,
    fetcher: async (_url, { headers }) => {
      sentHeaders = headers;
      return new Response(null, { status: headers['if-match'] === etag ? 200 : 412 });
    },
  });

  const result = await client.putObject('b', 'state/manifest.json', '{}', { ifMatch: 'W/"abc123"' });
  assert.equal(sentHeaders['if-match'], etag);
  assert.equal(result.ok, true);
  const expected = signRequest({
    ...credentials,
    method: 'PUT',
    url: `${endpoint}/b/state/manifest.json`,
    headers: { 'if-match': etag },
    body: '{}',
    now,
  });
  assert.equal(sentHeaders.authorization, expected.authorization);
});

test('If-None-Match·If-Match 412는 재시도 없이 preconditionFailed를 돌려준다', async () => {
  let attempts = 0;
  const seenHeaders = [];
  const client = createR2Client({
    accountId: 'acc123',
    accessKeyId: 'KEY12345',
    secretAccessKey: 'SECRET1234567890',
    sleep: async () => {},
    fetcher: async (_url, init) => {
      attempts++;
      seenHeaders.push(init.headers);
      return new Response('<Error><Code>PreconditionFailed</Code></Error>', { status: 412 });
    },
  });

  const r1 = await client.putObject('b', 'state/lock.json', '{}', { ifNoneMatch: '*' });
  assert.deepEqual(r1, { ok: false, status: 412, preconditionFailed: true });
  assert.equal(seenHeaders[0]['if-none-match'], '*');

  const r2 = await client.putObject('b', 'state/lock.json', '{}', { ifMatch: '"abc"' });
  assert.deepEqual(r2, { ok: false, status: 412, preconditionFailed: true });
  assert.equal(seenHeaders[1]['if-match'], '"abc"');
  assert.equal(attempts, 2);
});

test('429·5xx·네트워크 오류는 최대 3회 재시도하고 400·401·403·404는 재시도하지 않는다', async () => {
  let attempts = 0;
  const sleeps = [];
  const client = createR2Client({
    accountId: 'acc123',
    accessKeyId: 'ACCESS_SECRET_TOKEN_1',
    secretAccessKey: 'SUPER_SECRET_KEY_VALUE_2',
    sleep: async ms => { sleeps.push(ms); },
    fetcher: async url => {
      attempts++;
      if (url.endsWith('/transient')) {
        if (attempts < 3) return new Response('busy', { status: attempts === 1 ? 429 : 503 });
        return new Response('ok', { status: 200 });
      }
      if (url.endsWith('/forbidden')) {
        return new Response('Denied ACCESS_SECRET_TOKEN_1 SUPER_SECRET_KEY_VALUE_2', { status: 403 });
      }
      if (url.endsWith('/missing')) {
        return new Response('not found', { status: 404 });
      }
      throw new Error('socket hang up SUPER_SECRET_KEY_VALUE_2');
    },
  });

  const ok = await client.getObject('b', 'transient');
  assert.equal(ok.body.toString('utf8'), 'ok');
  assert.equal(attempts, 3);
  assert.equal(sleeps.length, 2);

  attempts = 0;
  const missing = await client.getObject('b', 'missing');
  assert.deepEqual([missing.ok, missing.notFound, attempts], [false, true, 1]);

  attempts = 0;
  await assert.rejects(
    client.getObject('b', 'forbidden'),
    err => {
      assert.equal(attempts, 1);
      assert.equal(err.status, 403);
      assert.equal(err.message.includes('ACCESS_SECRET_TOKEN_1'), false);
      assert.equal(err.message.includes('SUPER_SECRET_KEY_VALUE_2'), false);
      assert.match(err.message, /\[REDACTED\]/u);
      return true;
    },
  );

  attempts = 0;
  await assert.rejects(
    client.getObject('b', 'netfail'),
    err => {
      assert.equal(attempts, 3);
      assert.equal(err.message.includes('SUPER_SECRET_KEY_VALUE_2'), false);
      return true;
    },
  );

  assert.equal(redactSecrets('Bearer tok_1234567890 abc', ['abc']), 'Bearer [REDACTED] abc');
});

test('listObjectsV2는 페이지네이션과 XML 엔티티 디코딩을 처리한다', async () => {
  let page = 0;
  const client = createR2Client({
    accountId: 'acc123',
    accessKeyId: 'KEY12345',
    secretAccessKey: 'SECRET1234567890',
    sleep: async () => {},
    fetcher: async url => {
      page++;
      if (page === 1) {
        assert.match(url, /list-type=2/u);
        assert.match(url, /prefix=state%2Fsnapshots%2F/u);
        return new Response(`<?xml version="1.0"?><ListBucketResult><IsTruncated>true</IsTruncated><NextContinuationToken>tok2</NextContinuationToken><Contents><Key>state/snapshots/a&amp;1.sqlite.gz</Key><Size>100</Size><ETag>&quot;e1&quot;</ETag></Contents></ListBucketResult>`, { status: 200 });
      }
      assert.match(url, /continuation-token=tok2/u);
      return new Response(`<?xml version="1.0"?><ListBucketResult><IsTruncated>false</IsTruncated><Contents><Key>state/snapshots/b.sqlite.gz</Key><Size>200</Size><ETag>&quot;e2&quot;</ETag></Contents></ListBucketResult>`, { status: 200 });
    },
  });
  const listed = await client.listObjectsV2('b', { prefix: 'state/snapshots/' });
  assert.deepEqual(listed.objects.map(o => [o.key, o.size, o.etag]), [
    ['state/snapshots/a&1.sqlite.gz', 100, 'e1'],
    ['state/snapshots/b.sqlite.gz', 200, 'e2'],
  ]);
});
