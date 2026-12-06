// Saving a photo decision after the operator's sign-in ended opens the sign-in, which returns to the same screen with what was typed.
// 정본: [최고관리자 계정](../OPERATOR-SECURITY-CANON.md#최고관리자-계정) · [사진 판정](../src/features/review-evidence/ui/decision.ts)
import assert from 'node:assert/strict';
import { register } from 'node:module';

// The app imports `@/…` without file extensions. Node needs the folder and the extension.
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(specifier, context, next) {
  if (specifier.startsWith('@/')) return next(new URL('../src/' + specifier.slice(2) + '.ts', ${JSON.stringify(import.meta.url)}).href, context)
  return next(specifier, context)
}`));

const opened = [];
Object.defineProperty(globalThis, 'location', { value: { pathname: '/admin/submissions/7', search: '?page=2', assign: url => opened.push(url) }, configurable: true });
const stored = new Map();
Object.defineProperty(globalThis, 'sessionStorage', { value: { getItem: key => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, value),
  removeItem: key => stored.delete(key), key: index => [...stored.keys()][index] ?? null, get length() { return stored.size } }, configurable: true });
const { keepTyped, saveDecision, SigningInAgain, takeTyped } = await import('../src/features/review-evidence/ui/decision.ts');
const photo = { id: '7', version: 3 };
const answer = (status, body) => { globalThis.fetch = async () => Response.json(body, { status }); };

// 401: the 12-hour sign-in ended or was closed. 403 OPERATOR_AUTH_REQUIRED: the authenticator step, not asked for since 2026-12-06.
answer(401, { code: 'AUTH_REQUIRED' });
await assert.rejects(saveDecision(photo, 'failed'), SigningInAgain);
answer(403, { code: 'OPERATOR_AUTH_REQUIRED' });
await assert.rejects(saveDecision(photo, 'approved'), SigningInAgain);
assert.deepEqual(opened, ['/admin/login?next=%2Fadmin%2Fsubmissions%2F7%3Fpage%3D2', '/admin/login?next=%2Fadmin%2Fsubmissions%2F7%3Fpage%3D2']);

// A role that is missing, a conflict and a server failure do not leave the screen.
answer(403, { code: 'FORBIDDEN' });
await assert.rejects(saveDecision(photo, 'approved'), error => !(error instanceof SigningInAgain));
answer(409, { code: 'STATE_CHANGED' });
assert.equal(await saveDecision(photo, 'approved'), false);
answer(500, {});
await assert.rejects(saveDecision(photo, 'approved'), error => !(error instanceof SigningInAgain));
answer(201, {});
assert.equal(await saveDecision(photo, 'approved'), true);
assert.equal(opened.length, 2);

// What was typed comes back once to the same account, photo version and form; another account or a newer version gets nothing.
keepTyped('a', photo, 'review', { decision: 'failed', reason: '다리 이름판이 보이지 않습니다.' });
assert.equal(takeTyped('b', photo, 'review'), undefined);
assert.equal(takeTyped('a', { ...photo, version: 4 }, 'review'), undefined);
assert.equal(takeTyped('a', photo, 'change'), undefined);
assert.deepEqual(takeTyped('a', photo, 'review'), { decision: 'failed', reason: '다리 이름판이 보이지 않습니다.' });
assert.equal(takeTyped('a', photo, 'review'), undefined);
console.log('사진 판정 재로그인: 401은 같은 화면으로 돌아오는 운영 로그인을 열고 적은 판정·사유를 같은 계정에 돌려준다. 다른 거절은 화면에 남는다.');
