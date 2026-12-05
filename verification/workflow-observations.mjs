import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { inspectDocumentAuthority } from './document-authority.mjs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const manifest = JSON.parse(read('package-lock.json'));
const config = JSON.parse(read('lubyanka.json'));
const authority = inspectDocumentAuthority(fileURLToPath(new URL('../', import.meta.url)));
if (authority.errors.length) console.error(authority.errors.join('\n'));
const branchPolicy = read('BRANCH-MANAGEMENT.md');
const canon = read('CANONICAL.md');
const prd = read('PRD.md');
const stages = ['1. 최신 사용자 지시', '2. 이 PRD', '3. [문서 관계도]', '4. 코드를', '5. 정상'];
const indexes = stages.map(stage => prd.indexOf(stage));
const orderIsDocumented = indexes.every((value, index) => value >= 0 && (!index || value > indexes[index - 1]));

// The workflow package is pinned: package.json (as the lock file records it) names one exact version (an npm version, or the official GitHub release
// address of that version) and the lock file installed exactly that. Holds across version bumps, so the answer key need not change.
function packagePinned() {
  const declared = manifest.packages['']?.devDependencies?.['lubyanka-oracle-scaffold'];
  const locked = manifest.packages['node_modules/lubyanka-oracle-scaffold'];
  if (typeof declared !== 'string' || !locked?.version || !locked.integrity) return false;
  if (/^\d+\.\d+\.\d+$/.test(declared)) return locked.version === declared;
  const release = /^https:\/\/github\.com\/gelb2\/ProjectLubyanka\/releases\/download\/v(\d+\.\d+\.\d+)\/lubyanka-oracle-scaffold-(\d+\.\d+\.\d+)\.tgz$/.exec(declared);
  return Boolean(release) && release[1] === release[2] && locked.version === release[1] && locked.resolved === declared;
}

const observations = {
  'WORKFLOW-MACOS': process.platform === 'darwin' && config.localVerification === 'macos-native' &&
    !Object.hasOwn(config, 'image') && prd.includes('](ADR-001-MACOS-NATIVE.md)') &&
    existsSync(new URL('../ADR-001-MACOS-NATIVE.md', import.meta.url)),
  'WORKFLOW-PACKAGE': {
    pinned: packagePinned(),
    integration: config.integrationBranch,
    contract: config.contract,
    releaseDirection: branchPolicy.includes('develop`에서 `main`으로 한 방향'),
  },
  'WORKFLOW-CANON': authority.errors.length === 0 && canon.includes('](PRD.md)') && orderIsDocumented && [
    'QUEST-SYSTEM-CANON.md', 'TIMED-QUEST-EVIDENCE-CANON.md', 'PLACE-DATA-CANON.md',
    'WEB-ARCHITECTURE-CANON.md', 'INFRASTRUCTURE-MIGRATION-CANON.md',
    'VISUAL-DESIGN-CANON.md', 'design/TERRAIN-DATA-CANON.md', 'BRANCH-MANAGEMENT.md',
  ].every(path => {
    if (!canon.includes('](' + path)) return false;
    const owner = read(path);
    if (path === 'BRANCH-MANAGEMENT.md') return owner.startsWith('# ');
    return prd.includes('](' + path) && owner.includes(path.startsWith('design/') ? '](../PRD.md#' : '](PRD.md#');
  }),
};
console.log(JSON.stringify(observations));
