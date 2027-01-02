// node --test src/shared/server/share-card.test.mjs — 미리보기 언어, 머리 태그, 카드 그림.
// 정본: [검색과 공유 미리보기](../../../WEB-ARCHITECTURE-CANON.md#검색과-공유-미리보기)
import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import test from 'node:test'
import sharp from 'sharp'
import { brandHead, cardName, readVisitorKey, shareCard, shareMetadata, shareTongue, shareTongues, visitorKey } from './share-card.mjs'

const root = new URL('../../../', import.meta.url)
const ask = (query, header) => shareTongue(new URLSearchParams(query), header)

test('적힌 lang, Accept-Language의 q 순서, 영어의 차례로 언어를 고른다', () => {
  for (const [query, header, tongue] of [
    ['', undefined, 'en'], ['', '', 'en'], ['lang=ko', 'de', 'ko'], ['lang=KO-kr', '', 'ko'], ['lang=ja', '', 'ja'], ['lang=de', '', 'de'], ['lang=en', 'ko', 'en'],
    ['lang=fr', 'de-DE', 'de'], ['lang=', 'ja', 'ja'], ['lang=korean', '', 'en'],
    ['', 'ko-KR,ko;q=0.9,en-US;q=0.8', 'ko'], ['', 'en;q=0.5, ja;q=0.9', 'ja'], ['', 'fr-FR, de;q=0.7', 'de'], ['', 'fr', 'en'], ['', '*', 'en'],
    ['', 'fr, *;q=0.9, ko;q=0.5', 'en'], ['', 'ko;q=0, ja;q=0.1', 'ja'], ['', 'ko;q=abc, de', 'de'], ['', ';;,,', 'en'],
  ]) assert.equal(ask(query, header), tongue, `${query} | ${header}`)
})

const html = name => readFileSync(new URL('game-map/' + name, root), 'utf8')
const content = (page, key) => page.match(new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)"`, 'u'))?.[1]

test('실제 지도 화면 세 장에 도메인과 언어에 맞는 머리를 넣는다', () => {
  for (const file of ['index.html', 'explore.html', 'battle.html']) for (const [mode, host, title] of [
    [undefined, 'locationquest.rainmaker8492.workers.dev', 'LocationQuest · 서울 탐색과 ARGOS'], ['explore', 'atlas.sass.studio', 'Seoul Atlas'], ['battle', 'breach.sass.studio', 'Seoul Breach'],
  ]) {
    const url = new URL(`https://${host}/?city=seoul&lang=ja&utm=x`), page = brandHead(html(file), { mode, url }), at = file + ' ' + host
    assert.ok(page.includes(`<title>${title}</title>`), at)
    assert.equal(page.match(/<meta name="description"/gu).length, 1, at)
    assert.equal(content(page, 'og:title'), shareCard(mode, 'ja').title.replace('&', '&amp;'), at)
    assert.equal(content(page, 'og:url'), `https://${host}/?city=seoul&amp;lang=ja`, at)
    assert.equal(content(page, 'og:image'), `https://${host}/share/cards/${cardName(mode)}-ja.png`, at)
    assert.equal(content(page, 'og:image:secure_url'), content(page, 'og:image'), at)
    assert.equal(content(page, 'og:locale'), 'ja_JP', at)
    assert.equal(page.match(/og:locale:alternate/gu).length, 3, at)
    assert.equal(content(page, 'twitter:card'), 'summary_large_image', at)
    assert.equal(page.includes('href="/icons/atlas/icon-192.png"'), mode === 'explore', at)
    assert.equal(page.includes('href="/icon-192.png"'), mode !== 'explore', at)
    assert.equal(page.includes(`href="/icons/${cardName(mode)}/manifest.webmanifest"`), !!mode, at)
    assert.doesNotMatch(html(file), /og:|twitter:/u, '앱에 담는 원본에는 미리보기 태그를 넣지 않는다')
  }
})

test('주소의 값은 속성 밖으로 나가지 못한다', () => {
  const page = brandHead('<title>a</title>', { url: new URL('http://localhost/?city="><script>$&') })
  assert.doesNotMatch(page, /<script>/u)
  assert.doesNotMatch(page, /secure_url/u)
})

test('방문자 첫 화면의 열쇠는 64자 안에서 언어를 담는다', () => {
  for (const tongue of shareTongues) for (const explicit of [false, true]) {
    const key = visitorKey('d'.repeat(64), tongue, explicit)
    assert.match(key, /^[\w-]{1,64}$/u)
    assert.deepEqual(readVisitorKey(key), { tongue, explicit })
  }
  for (const key of ['home', 'abc-fr', 'abc', '-ko']) assert.equal(readVisitorKey(key), undefined, key)
  assert.equal(shareMetadata('ko', true).openGraph.url, '/?lang=ko')
  assert.equal(shareMetadata('en', false).openGraph.url, '/')
})

test('카드 12장은 1200×630 불투명 PNG이고 600KB 아래다', async () => {
  for (const mode of [undefined, 'explore', 'battle']) for (const tongue of shareTongues) {
    const file = new URL('public' + shareCard(mode, tongue).image, root)
    const { format, width, height, hasAlpha } = await sharp(readFileSync(file)).metadata()
    assert.deepEqual([format, width, height, hasAlpha], ['png', 1200, 630, false], file.pathname)
    assert.ok(statSync(file).size < 600_000, file.pathname)
  }
})
