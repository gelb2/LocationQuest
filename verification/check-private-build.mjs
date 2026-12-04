import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const variableNames = [
  'OPENAI_API_KEY', 'LOCATIONQUEST_OIDC_CLIENT_SECRET', 'LOCATIONQUEST_OIDC_COOKIE_KEY',
  'LOCATIONQUEST_MCP_INTROSPECTION_CLIENT_SECRET', 'LOCATIONQUEST_LOCAL_SECRET', 'LOCATIONQUEST_OFFER_KEY', 'LOCATIONQUEST_OPERATOR_KEY',
  'DATABASE_URL', 'LOCATIONQUEST_EVIDENCE_DATABASE_URL',
];
const markers = Object.fromEntries(variableNames.map(name => [name, randomBytes(32).toString('base64url')]));
const result = spawnSync('npm', ['run', 'build'], {
  cwd: root, env: { ...process.env, ...markers }, stdio: 'inherit', timeout: 90_000,
});
assert.equal(result.status, 0, result.error ?? result.signal);

let scanned = 0;
for (const directory of ['.next/static', 'public/game-map', '.next/server/app']) {
  const files = readdirSync(join(root, directory), { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile() && /\.(css|js|map|json|html|rsc|txt|body)$/u.test(entry.name)
      && (directory !== '.next/server/app' || /\.(html|rsc|txt|body)$/u.test(entry.name)));
  assert.ok(files.length > 0, directory);
  for (const entry of files) {
    const path = join(entry.parentPath, entry.name);
    const source = readFileSync(path);
    for (const [variable, marker] of Object.entries(markers)) {
      assert.ok(!source.includes(marker), `${relative(root, path)}에 ${variable} 값이 들어갔습니다.`);
    }
  }
  scanned += files.length;
}
console.log(`브라우저 전달 파일 ${scanned}개에서 서버 전용 합성 값 ${variableNames.length}개가 검출되지 않았습니다.`);
