// node --test cloudflare/asset-links.test.mjs
import assert from 'node:assert/strict'
import test from 'node:test'
import { assetLinks, releaseFingerprints } from './asset-links.mjs'

const print = byte => Array(32).fill(byte).join(':')

test('도메인마다 그 앱의 패키지 하나만 적는다', () => {
  const prints = { atlas: [print('AA')], breach: [print('0B'), print('1C')] }
  for (const [mode, name, product] of [['explore', 'studio.sass.argos.seoulatlas', 'atlas'], ['battle', 'studio.sass.argos.seoulbreach', 'breach']]) {
    const [statement, ...more] = assetLinks(mode, prints)
    assert.deepEqual(more, [])
    assert.deepEqual(statement, { relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: name, sha256_cert_fingerprints: prints[product] } })
  }
})

test('지문이 없거나 모르는 모드면 아무것도 내지 않고, 틀린 지문은 거절한다', () => {
  for (const mode of ['explore', 'battle', undefined, 'toString']) assert.equal(assetLinks(mode, { atlas: [], breach: [] }), undefined)
  for (const bad of [print('aa'), print('AA').slice(3), print('AA') + ':AA', 'AA'.repeat(32), '', 1]) {
    assert.throws(() => assetLinks('explore', { atlas: [bad], breach: [] }), /fingerprint/, String(bad))
  }
  assert.throws(() => assetLinks('battle', { atlas: [] }), /fingerprint/)
  for (const mode of ['explore', 'battle']) assert.doesNotThrow(() => assetLinks(mode, releaseFingerprints))
})
