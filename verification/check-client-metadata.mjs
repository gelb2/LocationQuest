// The client ID metadata document fetch (CIMD) on its own, against a local HTTPS server with a certificate made for the run:
// which addresses it refuses before connecting, redirects, size, time, content type, the document's own rules and the cache.
// node --experimental-strip-types verification/check-client-metadata.mjs
// 정본: [클라이언트 ID 메타데이터 문서](../USER-LLM-CANON.md#클라이언트-id-메타데이터-문서)
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { clientMetadata, ClientMetadataRefused, keptAtMost, metadataAddress, publicAddress } from '../src/features/quest-mcp/server/client-metadata.ts';

const folder = mkdtempSync(join(tmpdir(), 'lq-cimd-'));
const redirectAddress = value => typeof value === 'string' && /^https:\/\/[a-z0-9.-]+\/[^\s#]*$/u.test(value) ? value : undefined;
const asked = [];
let server, second;
try {
  execFileSync('openssl', ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes', '-days', '1', '-subj', '/CN=localhost',
    '-addext', 'subjectAltName=DNS:localhost', '-keyout', join(folder, 'key.pem'), '-out', join(folder, 'cert.pem')], { stdio: 'ignore' });
  const ca = readFileSync(join(folder, 'cert.pem'));
  const options = { key: readFileSync(join(folder, 'key.pem')), cert: ca };
  const answer = (request, response) => {
    asked.push(request.url);
    const document = name => JSON.stringify({ client_id: `https://localhost:${port}${request.url}`, client_name: name,
      redirect_uris: ['https://app.example.invalid/callback'] });
    const json = body => response.writeHead(200, { 'content-type': 'application/json; charset=utf-8' }).end(body);
    if (request.url === '/good.json') return json(document('Fixture app'));
    if (request.url.startsWith('/many-')) return json(document('Many'));
    if (request.url === '/chatgpt.json') return json(JSON.stringify({ ...JSON.parse(document('ChatGPT shape')),
      token_endpoint_auth_method: 'private_key_jwt', token_endpoint_auth_methods_supported: ['none', 'private_key_jwt'] }));
    if (request.url === '/secret.json') return json(JSON.stringify({ ...JSON.parse(document('Secret client')), token_endpoint_auth_method: 'client_secret_basic' }));
    if (request.url === '/other.json') return json(JSON.stringify({ ...JSON.parse(document('Other')), client_id: 'https://elsewhere.invalid/other.json' }));
    if (request.url === '/moved.json') return response.writeHead(302, { location: '/good.json' }).end();
    if (request.url === '/large.json') return json(JSON.stringify({ ...JSON.parse(document('Large')), padding: 'x'.repeat(6000) }));
    if (request.url === '/page.json') return response.writeHead(200, { 'content-type': 'text/html' }).end(document('Page'));
    if (request.url === '/slow.json') return setTimeout(() => json(document('Slow')), 4500);
    response.writeHead(404).end();
  };
  // localhost resolves to ::1 and 127.0.0.1: the same port on both.
  server = createServer(options, answer);
  await new Promise(resolve => server.listen(0, '::1', resolve));
  const port = server.address().port;
  second = createServer(options, answer);
  await new Promise(resolve => second.listen(port, '127.0.0.1', resolve));
  const local = { redirectAddress, ca, anyPort: true, allow: address => address === '127.0.0.1' || address === '::1' };
  const url = path => `https://localhost:${port}${path}`;
  const refusal = async (id, options, reason) => {
    await assert.rejects(clientMetadata(id, options), error => error instanceof ClientMetadataRefused && error.message === reason, id);
  };

  // Addresses on this network are refused; every resolved address must be public.
  for (const address of ['10.0.0.1', '172.16.5.4', '192.168.1.1', '169.254.169.254', '127.0.0.1', '100.64.0.1', '0.0.0.0', '224.0.0.1',
    '::1', '::', 'fe80::1', 'fc00::1', 'fd12::1', '::ffff:127.0.0.1', '::ffff:8.8.8.8', '2001:db8::1', '64:ff9b::a00:1']) assert.equal(publicAddress(address), false, address);
  for (const address of ['8.8.8.8', '1.1.1.1', '2606:4700::1111', '2a00:1450:4001::200e']) assert.equal(publicAddress(address), true, address);
  // Only HTTPS on 443 with a host name, a path and nothing else.
  for (const id of ['http://app.example.invalid/c.json', 'https://127.0.0.1/c.json', 'https://[::1]/c.json', 'https://app.example.invalid/',
    'https://app.example.invalid:8443/c.json', 'https://user@app.example.invalid/c.json', 'https://app.example.invalid/c.json#x',
    'https://app.example.invalid/c.json?x=1', 'https://APP.example.invalid/c.json']) assert.equal(metadataAddress(id), undefined, id);
  assert.ok(metadataAddress('https://chatgpt.com/oauth/client.json'));
  // localhost resolves to this computer: refused before any request.
  await refusal(url('/private.json'), { redirectAddress, ca, anyPort: true }, 'private address');
  assert.deepEqual(asked, []);

  const good = await clientMetadata(url('/good.json'), local);
  assert.deepEqual(good, { clientId: url('/good.json'), name: 'Fixture app', redirects: ['https://app.example.invalid/callback'] });
  assert.equal((await clientMetadata(url('/good.json'), local)).name, 'Fixture app');
  assert.deepEqual(asked, ['/good.json']);  // the second answer came from the cache
  assert.equal((await clientMetadata(url('/chatgpt.json'), local)).name, 'ChatGPT shape');  // lists none among its methods
  await refusal(url('/secret.json'), local, 'token_endpoint_auth_method');
  await refusal(url('/other.json'), local, 'client_id differs');
  await refusal(url('/moved.json'), local, 'status 302');
  assert.equal(asked.filter(path => path === '/good.json').length, 1);  // the redirect was not followed
  await refusal(url('/large.json'), local, 'too large');
  await refusal(url('/page.json'), local, 'not json');
  const began = Date.now();
  await refusal(url('/slow.json'), local, 'timeout');
  assert.ok(Date.now() - began < 4000, `${Date.now() - began} ms`);
  // A refusal is kept for a minute: asking again does not reach the server.
  const before = asked.length;
  await refusal(url('/moved.json'), local, 'status 302');
  assert.equal(asked.length, before);
  // Answers kept in memory stop at the limit: the oldest is asked again, the newest is not.
  for (let i = 0; i <= keptAtMost; i++) await clientMetadata(url(`/many-${i}.json`), local);
  const full = asked.length;
  await clientMetadata(url(`/many-${keptAtMost}.json`), local);
  assert.equal(asked.length, full);
  await clientMetadata(url('/many-0.json'), local);
  assert.equal(asked.length, full + 1);
  console.log('클라이언트 메타데이터 문서: 사설·루프백·링크로컬·IPv4 대응 주소 거절, HTTPS 443과 경로만, 이 컴퓨터로 풀리는 이름은 요청 전에 거절, '
    + '리다이렉트 안 따름, 5KB와 3초 상한, JSON만, 문서의 client_id가 주소와 같고 공개 클라이언트일 때만, 10분 저장과 거절 1분 저장, 기억하는 답 500개 상한을 확인했습니다.');
} finally {
  for (const each of [server, second]) {
    each?.closeAllConnections();
    each?.close();
  }
  rmSync(folder, { recursive: true, force: true });
}
