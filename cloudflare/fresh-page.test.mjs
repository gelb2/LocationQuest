import assert from 'node:assert/strict'
import test from 'node:test'
import { freshPage } from './fresh-page.mjs'

const answer = cookie => freshPage(new Request('https://example.test/', { headers: cookie ? { cookie } : {} }), new Response('지도', { headers: { 'Content-Type': 'text/html' } }))

test('지도 화면은 앞 화면과 다른 COOP 값을 보내 새 프로세스에서 열리게 한다', async () => {
  const first = answer(), kept = first.headers.get('Set-Cookie')
  assert.equal(first.headers.get('Cross-Origin-Opener-Policy'), 'same-origin')
  assert.match(kept, /^lq_page=0; Path=\/; Secure; SameSite=Lax$/)
  assert.equal(await first.text(), '지도')
  assert.equal(first.headers.get('Content-Type'), 'text/html')
  const second = answer('other=1; lq_page=0')
  assert.equal(second.headers.get('Cross-Origin-Opener-Policy'), 'same-origin-allow-popups')
  assert.match(second.headers.get('Set-Cookie'), /^lq_page=1/)
  assert.equal(answer('lq_page=1').headers.get('Cross-Origin-Opener-Policy'), 'same-origin')
})
