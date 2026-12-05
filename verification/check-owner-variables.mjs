// 정본: [Vercel이 관리하는 Neon](../INFRASTRUCTURE-MIGRATION-CANON.md#vercel이-관리하는-neon)
// The database owner's addresses the Vercel Neon integration puts into production (LQ_NEON_*): the server drops them at start, no
// app code reads them, and only the operator commands take the owner's connection, through one module.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const files = folder => readdirSync(join(root, folder), { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile() && /\.(ts|tsx|mjs|js)$/u.test(entry.name)).map(entry => join(entry.parentPath, entry.name));

const saved = { ...process.env };
Object.assign(process.env, { LQ_NEON_DATABASE_URL_UNPOOLED: 'postgresql://owner@example.invalid/x', LQ_NEON_PGPASSWORD: 'x', DATABASE_URL: 'postgresql://web@example.invalid/x' });
const { register } = await import('../src/instrumentation.ts');
register();
assert.deepEqual(Object.keys(process.env).filter(name => name.startsWith('LQ_NEON_')), []);
assert.equal(process.env.DATABASE_URL, 'postgresql://web@example.invalid/x');
process.env = saved;

const readers = files('src').filter(path => readFileSync(path, 'utf8').includes('LQ_NEON_')).map(path => relative(root, path));
assert.deepEqual(readers, ['src/instrumentation.ts'], 'app code reads the owner variables');
const owners = files('scripts').filter(path => readFileSync(path, 'utf8').includes('LQ_NEON_')).map(path => relative(root, path));
assert.deepEqual(owners, ['scripts/owner-connection.mjs'], 'operator commands take the owner connection through one module');
// The built server runs the hook, when a build is there.
if (existsSync(join(root, '.next/server'))) assert.ok(existsSync(join(root, '.next/server/instrumentation.js')), 'the build has no instrumentation hook');
console.log('소유자 연결 변수: 서버가 시작할 때 LQ_NEON_*을 지우고 웹 연결은 남기며, 앱 코드는 읽지 않고 운영 명령은 한 모듈로만 읽습니다.');
