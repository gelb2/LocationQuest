// When the privacy policy, the location terms and the location question open. 정본: [사용자가 할 일](../PRIVACY-CANON.md#사용자가-할-일)
// node --conditions=react-server --experimental-strip-types --no-warnings verification/check-legal-pages.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const { legalDraft, serviceProvider } = await import('../src/shared/server/provider.ts');
const filled = { LOCATIONQUEST_PROVIDER_NAME: '시험 사업자', LOCATIONQUEST_PROVIDER_ADDRESS: '시험 주소', LOCATIONQUEST_PROVIDER_PHONE: '시험 전화',
  LOCATIONQUEST_PROVIDER_EMAIL: 'test@example.invalid', LOCATIONQUEST_PRIVACY_OFFICER: '시험 책임자', LOCATIONQUEST_TERMS_DATE: '2027년 1월 1일' };
const names = [...Object.keys(filled), 'LOCATIONQUEST_LEGAL_PAGES', 'VERCEL_ENV'];

function under(values, read) {
  const kept = Object.fromEntries(names.map(name => [name, process.env[name]]));
  for (const name of names) delete process.env[name];
  Object.assign(process.env, values);
  try { return read(); } finally { for (const name of names) kept[name] === undefined ? delete process.env[name] : process.env[name] = kept[name]; }
}

// Published only with the switch on and all six values, on any deployment.
assert.equal(under(filled, serviceProvider), undefined);
assert.equal(under({ ...filled, LOCATIONQUEST_LEGAL_PAGES: 'yes' }, serviceProvider), undefined);
assert.equal(under({ ...filled, LOCATIONQUEST_PROVIDER_PHONE: '', LOCATIONQUEST_LEGAL_PAGES: 'on' }, serviceProvider), undefined);
assert.equal(under({ ...filled, LOCATIONQUEST_LEGAL_PAGES: 'on', VERCEL_ENV: 'production' }, serviceProvider)?.name, '시험 사업자');
// The draft shows the pages for review, never on the production deployment and never as published.
assert.equal(under({ LOCATIONQUEST_LEGAL_PAGES: 'draft' }, legalDraft)?.officer, '[사업자가 정함]');
assert.equal(under({ ...filled, LOCATIONQUEST_LEGAL_PAGES: 'draft' }, legalDraft)?.date, '2027년 1월 1일');
assert.equal(under({ ...filled, LOCATIONQUEST_LEGAL_PAGES: 'draft' }, serviceProvider), undefined);
assert.equal(under({ LOCATIONQUEST_LEGAL_PAGES: 'draft', VERCEL_ENV: 'production' }, legalDraft), undefined);
assert.equal(under({ ...filled, LOCATIONQUEST_LEGAL_PAGES: 'on' }, legalDraft), undefined);
// The page names the host that runs the service, and the draft beside it says the same.
const text = path => readFile(new URL(path, import.meta.url), 'utf8');
const page = await text('../src/app/privacy/page.tsx'), draft = await text('../PRIVACY-TERMS-DRAFT.md');
for (const words of [page, draft]) {
  assert.ok(words.includes('Cloudflare, Inc.') && words.includes('privacyquestions@cloudflare.com'));
  assert.doesNotMatch(words, /Vercel Inc\.|privacy@vercel\.com/u);
}
assert.doesNotMatch(page, /vercel/iu);
console.log('처리방침·위치 약관·위치 동의는 사업자 정보 여섯 개와 LOCATIONQUEST_LEGAL_PAGES=on이 모두 있을 때만 열리고, 초안(draft)은 운영 배포에서 열리지 않습니다.');
