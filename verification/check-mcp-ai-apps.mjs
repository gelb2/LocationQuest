// The AI apps' own clients against the disposable app, with the official MCP SDK client: Claude (web and apps) and Claude Code by their
// client metadata documents, Claude by dynamic registration, ChatGPT by its document. Each goes discovery → client → the participant's
// approval → tokens → initialize → tools/list → tool calls → the scope step-up → revocation → 401. Then the transport rules (protocol
// version header, Accept, GET/DELETE, Origin, notifications), the operator resource without a token, and a suspended member.
// The documents are the ones the apps publish (read 2026-12-07); they are put in mcp_clients as the server keeps a fetched one, so the
// app reads them without going out. Run with tools/server.py started with LOCATIONQUEST_MCP=on and the local sign-in on the same origin:
//   LQ_ORIGIN=http://127.0.0.1:43910 LQ_PG_SOCKET=<tools/sock-43910> LOCATIONQUEST_LOCAL_SECRET=<…> node verification/check-mcp-ai-apps.mjs
// 정본: [인가 서버](../USER-LLM-CANON.md#인가-서버) · [AI 앱 연결 조건](../USER-LLM-CANON.md#ai-앱-연결-조건)
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import zlib from 'node:zlib';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { UnauthorizedError } from '@modelcontextprotocol/sdk/client/auth.js';

const origin = process.env.LQ_ORIGIN, socket = process.env.LQ_PG_SOCKET, secret = process.env.LOCATIONQUEST_LOCAL_SECRET;
assert.ok(origin && socket && secret, 'LQ_ORIGIN, LQ_PG_SOCKET, LOCATIONQUEST_LOCAL_SECRET');
const mcp = new URL(origin + '/mcp');
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('PG')));
const sql = text => execFileSync('/opt/homebrew/opt/postgresql@18/bin/psql', ['-XqAt', '-h', socket, '-d', 'postgres', '-v', 'ON_ERROR_STOP=1'],
  { input: text, env, encoding: 'utf8' }).trim();
const results = [];
const note = (name, value) => { results.push([name, value]); console.log(`${name}: ${typeof value === 'string' ? value : JSON.stringify(value)}`); };

// The documents as published: Claude's hosted apps, Claude Code and ChatGPT.
const documents = {
  claude: { id: 'https://claude.ai/oauth/mcp-oauth-client-metadata', name: 'Claude', redirects: ['https://claude.ai/api/mcp/auth_callback'] },
  claudeCode: { id: 'https://claude.ai/oauth/claude-code-client-metadata', name: 'Claude Code', redirects: ['http://localhost/callback', 'http://127.0.0.1/callback'] },
  chatgpt: { id: 'https://chatgpt.com/oauth/client.json', name: 'ChatGPT', redirects: ['https://chatgpt.com/connector_platform_oauth_redirect'] },
};
const keep = document => sql(`SELECT mcp_keep_metadata_client('${document.id}', '${document.name}', ARRAY[${document.redirects.map(each => `'${each}'`).join(',')}])`);

async function signIn() {
  const response = await fetch(origin + '/api/local-session', { method: 'POST', headers: { Origin: origin, Authorization: 'Bearer ' + secret } });
  assert.equal(response.status, 200);
  return response.headers.getSetCookie().map(each => each.split(';')[0]).join('; ');
}
let cookie = await signIn();
// The local sign-in's player stands for a signed-up participant: an SNS sign-in makes the account one that opens again from another
// browser, and only such an account is connected (the anonymous one is checked below).
sql("INSERT INTO participant_web_identities (issuer, subject, account_id) VALUES ('https://sign-in.test', 'player', md5('player')::uuid) ON CONFLICT DO NOTHING");

/** The participant on the connect screen: what the screen reads, then the answer with the switches left on. */
async function approve(authorizationUrl, { allow = true, scopes, who = cookie } = {}) {
  const first = await fetch(authorizationUrl, { redirect: 'manual' });
  assert.equal(first.status, 303);
  const screen = new URL(first.headers.get('location'));
  assert.equal(screen.pathname, '/account/connect');
  const query = screen.search.slice(1);
  const shown = await fetch(`${origin}/api/oauth/consent?${query}`, { headers: { Cookie: who } });
  const facts = await shown.json();
  if (shown.status !== 200) return { status: shown.status, facts };
  const answer = await fetch(origin + '/api/oauth/consent', {
    method: 'POST', headers: { Cookie: who, Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify({ query, allow, scopes }),
  });
  const body = await answer.json();
  if (answer.status !== 200) return { status: answer.status, facts, body };
  const back = new URL(body.redirect);
  return { status: 200, facts, back, code: back.searchParams.get('code'), iss: back.searchParams.get('iss') };
}

/** An AI app's OAuth client as the SDK sees it. `fresh` drops the refresh token, so a step-up asks the participant again. */
class AppClient {
  constructor({ name, redirect, metadataUrl, register = [redirect] }) {
    Object.assign(this, { name, redirect, register, approval: { scopes: undefined } });
    if (metadataUrl) this.clientMetadataUrl = metadataUrl;
  }
  get redirectUrl() { return this.redirect; }
  get clientMetadata() {
    return { client_name: this.name, redirect_uris: this.register, grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'],
      token_endpoint_auth_method: 'none' };
  }
  clientInformation() { return this.info; }
  saveClientInformation(info) { this.info = info; }
  tokens() { return this.saved && this.fresh ? { ...this.saved, refresh_token: undefined } : this.saved; }
  saveTokens(tokens) { this.saved = tokens; this.fresh = false; }
  async redirectToAuthorization(url) { this.asked = url; this.answer = await approve(url, this.approval); }
  saveCodeVerifier(value) { this.verifier = value; }
  codeVerifier() { return this.verifier; }
}

/** Every MCP response the SDK saw, for the status and WWW-Authenticate of the step-up. */
function recording() {
  const seen = [];
  const recorded = async (url, init) => {
    const response = await fetch(url, init);
    if (String(url).startsWith(mcp.href)) seen.push({ status: response.status, challenge: response.headers.get('www-authenticate') });
    return response;
  };
  return { seen, fetch: recorded };
}

async function connect(app) {
  const record = recording();
  const client = new Client({ name: app.name, version: '1.0.0' });
  const first = new StreamableHTTPClientTransport(mcp, { authProvider: app, fetch: record.fetch });
  await assert.rejects(client.connect(first), UnauthorizedError);
  assert.equal(record.seen[0].status, 401);
  assert.equal(app.answer.status, 200, JSON.stringify(app.answer));
  assert.equal(app.answer.iss, origin);
  await first.finishAuth(app.answer.code);
  const transport = new StreamableHTTPClientTransport(mcp, { authProvider: app, fetch: record.fetch });
  await client.connect(transport);
  return { client, transport, record };
}

async function rpc(token, payload, headers = {}) {
  const response = await fetch(mcp, {
    method: 'POST', body: typeof payload === 'string' ? payload : JSON.stringify(payload),
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...headers },
  });
  const text = await response.text();
  return { status: response.status, headers: response.headers, body: text ? (() => { try { return JSON.parse(text); } catch { return text; } })() : null };
}
const form = (path, fields) => fetch(origin + path, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(fields) });
const listTools = { jsonrpc: '2.0', id: 2, method: 'tools/list' };

// --- Claude on the web and in the apps, by its metadata document ---------------------------------------------------------------
keep(documents.claude);
const claude = new AppClient({ name: 'Claude', redirect: documents.claude.redirects[0], metadataUrl: documents.claude.id });
const claudeSession = await connect(claude);
assert.equal(new URL(claude.asked).searchParams.get('client_id'), documents.claude.id);
assert.equal(new URL(claude.asked).searchParams.get('resource'), mcp.href);
assert.equal(new URL(claude.asked).searchParams.get('scope'), 'quest:read');
assert.equal(new URL(claude.asked).searchParams.get('code_challenge_method'), 'S256');
assert.deepEqual([claude.answer.facts.client, claude.answer.facts.redirectHost, claude.answer.facts.clientHost, claude.answer.facts.knownHost],
  ['Claude', 'claude.ai', 'claude.ai', true]);
const tools = (await claudeSession.client.listTools()).tools.map(tool => tool.name).sort();
note('Claude(CIMD) 도구 목록', tools);
assert.deepEqual(tools, ['accept_mission', 'check_plan', 'create_personal_course', 'find_courses', 'find_places', 'get_course', 'get_current_quest_brief', 'join_course', 'submit_photo']);
const brief = await claudeSession.client.callTool({ name: 'get_current_quest_brief', arguments: {} });
note('Claude(CIMD) get_current_quest_brief', brief.structuredContent.status);
const found = await claudeSession.client.callTool({ name: 'find_courses', arguments: {} });
assert.ok(found.structuredContent.courses.length > 0);
note('Claude(CIMD) find_courses 코스 수', found.structuredContent.courses.length);
const course = found.structuredContent.courses.find(each => !each.joined) ?? found.structuredContent.courses[0];

// The step-up: join_course with a read-only token is 403 with the scopes it needs; the participant approves joining, the call goes on.
claude.fresh = true;
claude.approval = { scopes: ['quest:join'] };
await assert.rejects(claudeSession.client.callTool({ name: 'join_course', arguments: { courseId: course.id } }), UnauthorizedError);
const refused = claudeSession.record.seen.at(-1);
assert.equal(refused.status, 403);
assert.match(refused.challenge, /error="insufficient_scope"/u);
assert.match(refused.challenge, /scope="quest:read quest:join"/u);
assert.equal(new URL(claude.asked).searchParams.get('scope'), 'quest:read quest:join');
await claudeSession.transport.finishAuth(claude.answer.code);
assert.equal(claude.saved.scope, 'quest:read quest:join');
const joined = await claudeSession.client.callTool({ name: 'join_course', arguments: { courseId: course.id } });
note("Claude(CIMD) 403 뒤 다시 승인하고 join_course", joined.structuredContent?.outcome ?? joined);
assert.ok(!joined.isError, JSON.stringify(joined));

// Every participant tool's answer links the game (user instruction 2026-12-07): structuredContent.url, the text's last line
// `열기: <url>`, and the page answers 200 for the signed-in participant.
const linkRows = [];
// A refusal has no structuredContent (clients check it against the output schema even for errors): its details are the last text block.
const details = result => result.structuredContent ?? (result.isError ? JSON.parse(result.content.at(-1).text) : {});
async function linked(tool, result, expected, extra = {}) {
  const value = details(result), last = (result.content?.[0]?.text ?? '').split('\n').at(-1);
  if (result.isError) assert.equal(result.structuredContent, undefined, `${tool} 거절에 structuredContent 없음`);
  assert.equal(value.url, expected, `${tool} url`);
  assert.equal(last, '열기: ' + expected, `${tool} 열기 줄`);
  const page = await fetch(expected, { headers: { Cookie: cookie }, redirect: 'manual' });
  const pages = { url: page.status };
  for (const [key, address] of Object.entries(extra)) {
    assert.ok(typeof address === 'string' && address.startsWith(origin + '/'), `${tool} ${key}`);
    pages[key] = (await fetch(address, { headers: { Cookie: cookie }, redirect: 'manual' })).status;
  }
  assert.ok(Object.values(pages).every(status => status === 200), `${tool} ${JSON.stringify(pages)}`);
  linkRows.push({ tool, url: expected.slice(origin.length), ...Object.fromEntries(Object.entries(extra).map(([key, address]) => [key, address.slice(origin.length, origin.length + 60)])), pages });
}
const coursePage = id => `${origin}/runs/${id}`;
const issued = sql(`SELECT issue_id FROM quest_issues i JOIN program_participations p USING (participation_id) WHERE p.account_id = md5('player')::uuid
  AND i.state IN ('issued', 'needs_resubmission') AND i.deadline_at >= now()`).split('\n').filter(Boolean);
await linked('get_current_quest_brief', brief, issued.length === 1 ? `${origin}/quests/${issued[0]}` : origin + '/', { recordUrl: brief.structuredContent.recordUrl });
await linked('find_courses', found, origin + '/');
for (const each of found.structuredContent.courses) {
  assert.equal(each.url, coursePage(each.id));
  if (each.mapUrl) assert.ok(each.mapUrl.startsWith(origin + '/game-map/index.html?view=3d'), each.mapUrl);
}
const mapped = found.structuredContent.courses.find(each => each.mapUrl);
note('find_courses 코스별 주소', { courses: found.structuredContent.courses.length, withMap: found.structuredContent.courses.filter(each => each.mapUrl).length,
  mapStatus: mapped ? (await fetch(mapped.mapUrl)).status : null });
await linked('join_course', joined, coursePage(course.id), { nextUrl: joined.structuredContent.nextUrl, ...(joined.structuredContent.mapUrl && { mapUrl: joined.structuredContent.mapUrl }) });
const read = await claudeSession.client.callTool({ name: 'get_course', arguments: { courseId: course.id } });
await linked('get_course', read, coursePage(course.id), { recordUrl: read.structuredContent.recordUrl, ...(read.structuredContent.mapUrl && { mapUrl: read.structuredContent.mapUrl }) });
const plan = await claudeSession.client.callTool({ name: 'check_plan', arguments: { courseId: course.id, maxMinutes: 90 } });
await linked('check_plan', plan, coursePage(course.id));
const areas = await claudeSession.client.callTool({ name: 'find_places', arguments: {} });
await linked('find_places(지역 목록)', areas, origin + '/');
const area = areas.structuredContent.areas.toSorted((a, b) => b.places - a.places)[0];
const places = await claudeSession.client.callTool({ name: 'find_places', arguments: { areaCode: area.areaCode } });
// The model sees the text only: the second text block repeats the values as JSON, so the place IDs reach it.
const placeJson = JSON.parse(places.content[1].text);
assert.deepEqual(placeJson.places.map(each => each.id), places.structuredContent.places.map(each => each.id));
assert.ok(places.content[0].text.includes('placeId ' + places.structuredContent.places[0].id));
note('find_places 글 답의 장소 ID', { inText: true, jsonPlaces: placeJson.places.length });
await linked('find_places(장소)', places, origin + '/', places.structuredContent.places.find(each => each.mapUrl) ? { mapUrl: places.structuredContent.places.find(each => each.mapUrl).mapUrl } : {});
// The personal course needs course:personal. The challenge names what the token holds with it, and approving only the new switch
// keeps joining: approval adds to the app's grant.
claude.fresh = true;
claude.approval = { scopes: ['course:personal'] };
// Three or four places 250–1,200 m apart, so the plan can pass the course rules and the created course's address is checked too.
const apart = (a, b) => { const t = Math.PI / 180; return 6371000 * Math.hypot((b.longitude - a.longitude) * t * Math.cos((a.latitude + b.latitude) / 2 * t), (b.latitude - a.latitude) * t); };
const pool = places.structuredContent.places;
let chain = [];
for (const start of pool) {
  chain = [start];
  while (chain.length < 4) {
    const next = pool.find(each => !chain.includes(each) && apart(chain.at(-1), each) > 250 && apart(chain.at(-1), each) < 1200);
    if (!next) break;
    chain.push(next);
  }
  if (chain.length >= 3) break;
}
const stops = chain.map(each => ({ placeId: each.id }));
await assert.rejects(claudeSession.client.callTool({ name: 'create_personal_course', arguments: { stops } }), UnauthorizedError);
assert.match(claudeSession.record.seen.at(-1).challenge, /scope="quest:read quest:join course:personal"/u);
await claudeSession.transport.finishAuth(claude.answer.code);
assert.equal(claude.saved.scope, 'quest:read quest:join course:personal');
note('개인 코스 권한만 켠 재승인 뒤 권한', claude.saved.scope);
// Names instead of IDs: a name one public place carries is that place, so the call is not refused as UNKNOWN_PLACE.
const named = await claudeSession.client.callTool({ name: 'create_personal_course', arguments: { stops: chain.map(each => ({ placeId: each.name })) } });
const namedOutcome = named.isError ? details(named).code : named.structuredContent.outcome;
note('이름으로 보낸 개인 코스', namedOutcome);
const made = await claudeSession.client.callTool({ name: 'create_personal_course', arguments: { stops } });
if (made.isError) await linked(`create_personal_course(${details(made).code})`, made, origin + '/account#my-courses');
else await linked('create_personal_course', made, coursePage(made.structuredContent.runId), { recordUrl: made.structuredContent.recordUrl });
// Accepting a mission needs quest:play: approved again, it is added, and the mission is marked as received without a location.
claude.fresh = true;
claude.approval = { scopes: ['quest:play'] };
await assert.rejects(claudeSession.client.callTool({ name: 'accept_mission', arguments: { courseId: course.id } }), UnauthorizedError);
await claudeSession.transport.finishAuth(claude.answer.code);
assert.equal(claude.saved.scope, 'quest:read quest:join course:personal quest:play');
const accepted = await claudeSession.client.callTool({ name: 'accept_mission', arguments: { courseId: course.id } });
if (accepted.isError) note('accept_mission 거절', details(accepted));
else {
  const issue = accepted.structuredContent.issueId;
  await linked('accept_mission', accepted, `${origin}/quests/${issue}`, { cameraUrl: accepted.structuredContent.cameraUrl, courseUrl: accepted.structuredContent.courseUrl });
  note('accept_mission', { outcome: accepted.structuredContent.outcome, minutesLeft: accepted.structuredContent.minutesLeft,
    withoutLocation: sql(`SELECT accepted_without_location FROM quest_issues WHERE issue_id = '${issue}'`) });
  // A photo: without an image the camera screen is offered; with one (a 1×1 PNG made here) the receipt is marked as the app's.
  const noImage = await claudeSession.client.callTool({ name: 'submit_photo', arguments: {} });
  await linked('submit_photo(IMAGE_REQUIRED)', noImage, `${origin}/quests/${issue}#camera`);
  const chunk = (type, data) => { const body = Buffer.concat([Buffer.from(type), data]), size = Buffer.alloc(4), crc = Buffer.alloc(4);
    size.writeUInt32BE(data.length); crc.writeUInt32BE(zlib.crc32(body)); return Buffer.concat([size, body, crc]); };
  const header = Buffer.alloc(13); header.writeUInt32BE(1, 0); header.writeUInt32BE(1, 4); header[8] = 8; header[9] = 2;
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', zlib.deflateSync(Buffer.from([0, 200, 120, 40]))), chunk('IEND', Buffer.alloc(0))]);
  const sent = await claudeSession.client.callTool({ name: 'submit_photo', arguments: { image: { data: png.toString('base64'), mimeType: 'image/png' } } });
  if (sent.isError) note('submit_photo 거절', details(sent));
  else {
    await linked('submit_photo', sent, `${origin}/quests/${issue}`, { cameraUrl: sent.structuredContent.cameraUrl });
    note('submit_photo', { review: sent.structuredContent.review, row: sql(`SELECT submitted_via || ' ' || (mcp_client_id = '${documents.claude.id}') FROM quest_submissions WHERE submission_id = '${sent.structuredContent.submissionId}'`) });
  }
}
const missing = await claudeSession.client.callTool({ name: 'get_course', arguments: { courseId: '00000000-0000-4000-8000-000000000000' } });
await linked('get_course(UNKNOWN_COURSE)', missing, origin + '/');
for (const row of linkRows) note('주소 ' + row.tool, row);

// Unknown tool and wrong arguments.
const unknown = await rpc(claude.saved.access_token, { jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name: 'no_such_tool', arguments: {} } }, { 'MCP-Protocol-Version': '2025-11-25' });
note('없는 도구', unknown.body.error ?? unknown.body.result);
const wrong = await rpc(claude.saved.access_token, { jsonrpc: '2.0', id: 10, method: 'tools/call', params: { name: 'get_course', arguments: { courseId: 7 } } }, { 'MCP-Protocol-Version': '2025-11-25' });
note('잘못된 인수', wrong.body.error ?? { isError: wrong.body.result?.isError, text: wrong.body.result?.content?.[0]?.text?.slice(0, 80) });

// Revocation by the app (RFC 7009): the token and the refresh token stop at once.
const { access_token: claudeAccess, refresh_token: claudeRefresh } = claude.saved;
assert.equal((await form('/api/oauth/revoke', { token: claudeRefresh, client_id: documents.claude.id })).status, 200);
const afterRevoke = await rpc(claudeAccess, listTools);
assert.equal(afterRevoke.status, 401);
assert.match(afterRevoke.headers.get('www-authenticate'), /error="invalid_token"/u);
const refreshAfter = await form('/api/oauth/token', { grant_type: 'refresh_token', refresh_token: claudeRefresh, client_id: documents.claude.id });
note('철회 뒤', { mcp: afterRevoke.status, refresh: `${refreshAfter.status} ${(await refreshAfter.json()).error}` });

// --- Claude by dynamic registration, with the claude.com callback beside claude.ai ------------------------------------------------
const claudeDcr = new AppClient({ name: 'Claude', redirect: 'https://claude.ai/api/mcp/auth_callback',
  register: ['https://claude.ai/api/mcp/auth_callback', 'https://claude.com/api/mcp/auth_callback'] });
const dcrSession = await connect(claudeDcr);
assert.match(claudeDcr.info.client_id, /^lqc_/u);
note('Claude(DCR, claude.ai·claude.com) 도구 수', (await dcrSession.client.listTools()).tools.length);

// --- Claude Code by its metadata document: loopback addresses without a port, the request with one --------------------------------
keep(documents.claudeCode);
const code = new AppClient({ name: 'Claude Code', redirect: 'http://localhost:3118/callback', metadataUrl: documents.claudeCode.id });
const codeSession = await connect(code);
assert.equal(code.answer.facts.loopback, true);
note('Claude Code(CIMD, http://localhost:3118/callback) 도구 수', (await codeSession.client.listTools()).tools.length);
const code127 = new AppClient({ name: 'Claude Code', redirect: 'http://127.0.0.1:51234/callback', metadataUrl: documents.claudeCode.id });
await connect(code127);
// Approving the same app again ends the first connection (USER-LLM-CANON 인가 서버).
note('Claude Code(CIMD, http://127.0.0.1:51234/callback)', { connected: true, firstToken: (await rpc(code.saved.access_token, listTools)).status });

// --- ChatGPT by its metadata document: the scope challenge comes back in the tool result ----------------------------------------
keep(documents.chatgpt);
const chatgpt = new AppClient({ name: 'ChatGPT', redirect: documents.chatgpt.redirects[0], metadataUrl: documents.chatgpt.id });
const gptSession = await connect(chatgpt);
const gptJoin = await gptSession.client.callTool({ name: 'join_course', arguments: { courseId: course.id } });
assert.equal(gptJoin.isError, true);
assert.match(gptJoin._meta['mcp/www_authenticate'][0], /error="insufficient_scope".*error_description=/u);
note('ChatGPT(CIMD) 권한 없는 join_course', { status: gptSession.record.seen.at(-1).status, meta: gptJoin._meta['mcp/www_authenticate'][0].slice(0, 60) });

// --- Transport rules, with a live token -------------------------------------------------------------------------------------------
const token = code127.saved.access_token;
const initialize = version => rpc(token, { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: version, capabilities: {}, clientInfo: { name: 'probe', version: '0' } } });
for (const version of ['2025-11-25', '2025-06-18', '2025-03-26', '2026-07-28']) {
  const answer = await initialize(version);
  note(`initialize ${version}`, { status: answer.status, protocolVersion: answer.body?.result?.protocolVersion ?? answer.body, session: answer.headers.get('mcp-session-id') });
}
note('notifications/initialized', (await rpc(token, { jsonrpc: '2.0', method: 'notifications/initialized' }, { 'MCP-Protocol-Version': '2025-11-25' })).status);
for (const version of ['2025-11-25', '1999-01-01']) {
  const answer = await rpc(token, listTools, { 'MCP-Protocol-Version': version });
  note(`tools/list MCP-Protocol-Version ${version}`, { status: answer.status, error: answer.body.error?.code });
}
// A 2026-07-28 request (no initialize, version in the header and _meta): 400 without a 2026-07-28 error code, so a dual-era app falls back.
const modern = await rpc(token, { jsonrpc: '2.0', id: 3, method: 'tools/list', params: { _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28',
  'io.modelcontextprotocol/clientInfo': { name: 'probe', version: '0' }, 'io.modelcontextprotocol/clientCapabilities': {} } } },
  { 'MCP-Protocol-Version': '2026-07-28', 'Mcp-Method': 'tools/list' });
assert.equal(modern.status, 400);
assert.ok(![-32020, -32021, -32022].includes(modern.body.error?.code));
note('2026-07-28 형식 요청', { status: modern.status, error: modern.body.error?.code });
note('Accept: application/json 만', (await rpc(token, listTools, { Accept: 'application/json' })).status);
note('배치', (await rpc(token, [listTools, listTools])).status);
for (const [path, guide] of [['/mcp', '/account/ai'], ['/mcp/operator', '/admin/connect']]) {
  const opened = await fetch(origin + path, { redirect: 'manual', headers: { Accept: 'text/html,application/xhtml+xml,*/*;q=0.8' } });
  assert.deepEqual([opened.status, opened.headers.get('location')], [303, origin + guide]);
  const stream = await fetch(origin + path, { headers: { Accept: 'text/event-stream' } });
  assert.deepEqual([stream.status, stream.headers.get('content-type')], [405, 'application/json']);
  note(`브라우저로 연 ${path}`, { html: `${opened.status} ${guide}`, stream: `${stream.status} ${(await stream.json()).error.code}` });
}
for (const method of ['GET', 'DELETE']) note(`${method} /mcp`, (await fetch(mcp, { method, headers: { Authorization: 'Bearer ' + token } })).status);
for (const each of ['https://claude.ai', 'https://claude.com', 'https://chatgpt.com', origin, 'https://outside.invalid']) {
  note(`Origin ${each}`, (await rpc(token, listTools, { Origin: each, 'MCP-Protocol-Version': '2025-11-25' })).status);
}
note('토큰을 주소에', (await fetch(`${mcp.href}?access_token=${token}`, { method: 'POST', body: JSON.stringify(listTools),
  headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' } })).status);
note('운영 리소스에 참가자 토큰', (await fetch(origin + '/mcp/operator', { method: 'POST', body: JSON.stringify(listTools),
  headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', Authorization: 'Bearer ' + token } })).status);
// offline_access (a refresh token, which every grant gets) is taken and dropped, not refused as an unknown scope.
const withOffline = new URL(claude.asked); withOffline.searchParams.set('scope', 'quest:read offline_access');
const offline = await approve(withOffline.href);
assert.deepEqual([offline.status, offline.facts.scopes], [200, ['quest:read']]);
note('scope에 offline_access', { status: offline.status, scopes: offline.facts.scopes });
const resourceUpper = await approve(claude.asked.href.replace(encodeURIComponent(mcp.href), encodeURIComponent(mcp.href.replace('http://127.0.0.1', 'HTTP://127.0.0.1'))));
note('resource 스킴 대문자', resourceUpper.status);

// --- Operator resource without a token ----------------------------------------------------------------------------------------------
const operator = await fetch(origin + '/mcp/operator', { method: 'POST', body: JSON.stringify(listTools), headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' } });
note('운영 리소스 401', { status: operator.status, challenge: operator.headers.get('www-authenticate') });
const operatorMetadata = await (await fetch(origin + '/.well-known/oauth-protected-resource/mcp/operator')).json();
note('운영 보호 리소스 문서', operatorMetadata);
note('운영 리소스 Origin https://claude.ai', (await fetch(origin + '/mcp/operator', { method: 'POST', body: JSON.stringify(listTools),
  headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', Origin: 'https://claude.ai' } })).status);
note('운영 리소스 Origin https://outside.invalid', (await fetch(origin + '/mcp/operator', { method: 'POST', body: JSON.stringify(listTools),
  headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', Origin: 'https://outside.invalid' } })).status);

// --- An account with neither a nickname nor an SNS sign-in: the approval is refused with the connect screen's words; refusing still answers -
// The local sign-in reads only its own session at this origin, so the player loses its SNS sign-in for this step and gets it back after.
const grantsBefore = sql("SELECT count(*) FROM mcp_grants WHERE account_id = md5('player')::uuid");
sql("DELETE FROM participant_web_identities WHERE issuer = 'https://sign-in.test' AND subject = 'player'");
const anonymousAllow = await approve(claude.asked.href);
const anonymousRefuse = await approve(claude.asked.href, { allow: false });
const grantsAfter = sql("SELECT count(*) FROM mcp_grants WHERE account_id = md5('player')::uuid");
sql("INSERT INTO participant_web_identities (issuer, subject, account_id) VALUES ('https://sign-in.test', 'player', md5('player')::uuid)");
note('익명 계정의 승인', { allow: `${anonymousAllow.status} ${anonymousAllow.body?.code}`, message: anonymousAllow.body?.message,
  refuse: `${anonymousRefuse.status} ${anonymousRefuse.back?.searchParams.get('error')}`, grants: `${grantsBefore} → ${grantsAfter}` });
assert.equal(anonymousAllow.status, 403);
assert.deepEqual(anonymousAllow.body, { code: 'SIGNUP_REQUIRED', message: '휴대폰 게임에서 먼저 회원가입한 뒤 연결하세요. 가입했으면 그 닉네임으로 로그인합니다.' });
assert.equal(anonymousRefuse.back?.searchParams.get('error'), 'access_denied');
assert.equal(grantsAfter, grantsBefore);

// --- A suspended member: the token, the refresh and a new approval stop; the connections end ---------------------------------------
const player = sql("SELECT md5('player')::uuid"), admin = sql("SELECT md5('visitor')::uuid");
sql(`INSERT INTO account_roles VALUES ('${admin}', 'super_admin') ON CONFLICT DO NOTHING`);
assert.equal(sql(`SELECT change_account_suspension('${admin}', '${player}', true, '시험')`), 'changed');
const suspendedCall = await rpc(token, listTools);
const suspendedRefresh = await form('/api/oauth/token', { grant_type: 'refresh_token', refresh_token: code127.saved.refresh_token, client_id: documents.claudeCode.id });
const again = new AppClient({ name: 'Claude Code', redirect: 'http://localhost:3118/callback', metadataUrl: documents.claudeCode.id });
const againClient = new Client({ name: 'again', version: '1' });
await againClient.connect(new StreamableHTTPClientTransport(mcp, { authProvider: again })).catch(() => {});
note('정지한 회원', { mcp: suspendedCall.status, refresh: `${suspendedRefresh.status} ${(await suspendedRefresh.json()).error}`,
  newApproval: again.answer?.status, liveGrants: sql(`SELECT count(*) FROM mcp_grants WHERE account_id = '${player}' AND revoked_at IS NULL`) });
assert.equal(suspendedCall.status, 401);
assert.notEqual(again.answer?.status, 200);
sql(`SELECT change_account_suspension('${admin}', '${player}', false, '시험')`);
console.log(`ok ${results.length}`);
