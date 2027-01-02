// Search and link preview basics on the local server: what robots.txt keeps crawlers off, the first screen's title, description,
// preview picture and schema.org data, and noindex on a participant's own screens. [Search and previews](../WEB-ARCHITECTURE-CANON.md#검색과-공유-미리보기)
import assert from 'node:assert/strict';

const origin = process.argv[2];
const read = async path => {
  const response = await fetch(origin + path, { redirect: 'manual' });
  return { status: response.status, text: await response.text() };
};
const meta = (html, key) => html.match(new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)"`, 'u'))?.[1];

const robots = await read('/robots.txt');
assert.equal(robots.status, 200);
for (const path of ['/api/', '/admin', '/mcp', '/ranking']) assert.ok(robots.text.includes('Disallow: ' + path), path);
assert.ok(!robots.text.includes('Disallow: /runs'), 'courses stay open to crawlers');

const home = (await read('/')).text;
assert.ok(home.includes('<title>LocationQuest · 경기도 광주시 장소 찾기 게임</title>'));
assert.ok(meta(home, 'description')?.startsWith('경기도 광주시의 다리'));
assert.ok(meta(home, 'og:image')?.endsWith('/share/cards/main-en.png'));
assert.equal(meta(home, 'og:locale'), 'en_US');
assert.ok(meta((await read('/?lang=ko')).text, 'og:image')?.endsWith('/share/cards/main-ko.png'));
assert.equal(meta(home, 'twitter:card'), 'summary_large_image');
assert.equal(meta(home, 'robots'), undefined);
const data = JSON.parse(home.match(/<script type="application\/ld\+json"[^>]*>([^<]*)<\/script>/u)[1]);
assert.equal(data['@type'], 'WebSite');

for (const path of ['/account', '/ranking']) assert.match(meta((await read(path)).text, 'robots') ?? '', /noindex/u, path);
assert.equal((await read('/sitemap.xml')).status, 200);
console.log('robots.txt가 운영·API·MCP·순위를 막고, 첫 화면에 제목·설명·미리보기 그림·WebSite 구조화 데이터가 있고, 내 기록과 순위가 noindex입니다.');
