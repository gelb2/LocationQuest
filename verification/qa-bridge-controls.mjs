import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const action = process.argv[2];
const policy = JSON.parse(readFileSync('gost.json', 'utf8'));
const check = policy.verify_commands.find(item => item.id === 'songjeong-rail-contact');
const instruction = readFileSync('verification/qa-bridge-order.txt', 'utf8');

if (action === 'plan-check') {
  const reference = readFileSync(check.goal.reference);
  const agrees = createHash('sha256').update(reference).digest('hex') === check.goal.sha256;
  console.log(JSON.stringify({ 'BRIDGE-QA-HOST': agrees && check.measurement.expected === 16 }));
} else if (action === 'review-plan') {
  const plan = JSON.parse(process.env.LUBYANKA_PLAN_JSON);
  const decision = plan.decisions.find(item => item.id === 'BRIDGE-QA-HOST');
  const accepted = plan.instruction.trim() === instruction.trim() && !!decision &&
    decision.path === 'LUBYANKA-SELF-CRITIQUE.md' && decision.decision.includes('16') &&
    decision.falsifier.includes('16');
  console.log(JSON.stringify({ accepted, reasons: ['송정교 원본의 기둥 16곳과 독립 검측을 계획에 연결한다.'],
    coverage: accepted ? [{ quote: plan.instruction, ids: ['BRIDGE-QA-HOST'] }] : [] }));
} else if (action === 'report') {
  const report = JSON.parse(readFileSync(0, 'utf8'));
  const referencePinned = report.verdict?.results?.some(item => item.id === 'BRIDGE-QA-HOST' && item.observed === true);
  const value = report.verdict?.results?.find(item => item.id === 'BRIDGE-FOOT-CONTACT')?.observed;
  const sourceMatches = (claim, path) => claim.evidence.some(item => item.kind === 'source' && item.path === path);
  console.log(JSON.stringify(report.claims.map(claim => {
    const isPlan = claim.id === 'BRIDGE-QA-HOST';
    const accepted = isPlan
      ? referencePinned && sourceMatches(claim, 'gost.json')
      : value === 16 && claim.id === 'BRIDGE-FOOT-CONTACT' && sourceMatches(claim, 'game-map/src/world-real/bridges.js');
    const reason = isPlan ? '고정한 송정교 원본과 계획의 측정 지점 수를 확인한다.'
      : '동일 후보의 렌더 조립에서 상판에 놓인 접촉층 16곳을 확인한다.';
    return { id: claim.id, case: claim.case, accepted, reason };
  })));
}
