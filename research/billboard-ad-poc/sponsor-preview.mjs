// 정본: [기간제 직접 광고 시험](../../SKY-ADS-CANON.md#기간제-직접-광고-시험)
import { readFileSync } from 'node:fs';
import { selectGround, summarizeGround } from './sponsor-inventory.mjs';
import { preview } from './sponsor-schedule.mjs';

const cities = { seoul: '서울', gwangju: '경기 광주' };
const modes = { explore: '둘러보기', battle: '아르고스 전투' };
const placements = { 'plane-banner': '비행기 현수막', 'digital-screen': '전광판', 'printed-board': '인쇄 광고판' };
const results = { sponsor: '계약 소재', demo: '데모', overlap: '겹침 · 데모', 'format-mismatch': '규격 불일치 · 데모', unsupported: '미지원', changed: '자리 또는 규격 변경', 'placement-changed': '자리 지문 불일치 · 데모' };
const states = { active: '승인 기간', pending: '승인 대기', revoked: '승인 취소', upcoming: '시작 전', expired: '만료', 'placement-changed': '자리 지문 불일치' };

function printInventory() {
  const { faces, ads, groups, selectableByMedia } = summarizeGround();
  console.log('서울 지상 자리 파일 · 광고 면 ' + faces + '개 · 소재를 나눠 쓰는 조각을 합친 자리 ' + ads + '개');
  console.log('선택 가능 · 전광판 ' + selectableByMedia['digital-screen'] + '자리 · 인쇄 광고판 ' + selectableByMedia['printed-board'] + '자리');
  console.table(groups.map(({ kind, format, faces, wrappedFaces, ads, selectable, example }) =>
    ({ 매체: kind, 규격: format, 면: faces, 분할면: wrappedFaces, 자리: ads, '선택 가능': selectable, '선택 견본': example })));
}

function printFingerprint(id) {
  if (!id) throw new RangeError('--fingerprint 뒤에 서울 지상 자리 ID를 입력하세요.');
  const { key, status, fingerprint } = selectGround(id);
  if (status !== 'supported') throw new RangeError('현재 직접 광고를 배정할 수 없는 자리입니다.');
  console.log(JSON.stringify({ slot: key, fingerprint }, null, 2));
}

function printPreview([date = '2027-01-03', file = new URL('./sponsor-example.json', import.meta.url)], selected) {
  if (selected === '--site') throw new RangeError('--site 뒤에 서울 지상 자리 ID를 입력하세요.');
  const query = selected ? city => city === 'seoul' ? [selectGround(selected)] : [] : undefined;
  const rows = preview(JSON.parse(readFileSync(file, 'utf8')), date, query);
  console.log(date + ' (한국 날짜) · 기간제 광고 가상 소재 미리보기');
  if (!selected) console.log('비행기 현수막은 지도 카메라와 표시 조건을 충족할 때 보입니다.');
  for (const [key, city] of Object.entries(cities)) {
    const local = rows.filter(row => row.city === key);
    if (!local.length) continue;
    console.log('\n' + city);
    for (const { mode, slot, ref, format, result, asset, candidates } of local) {
      const detail = candidates.map(c => [c.asset, c.starts + '~' + c.ends + ' 전', c.days + '일', states[c.status]].join(' '));
      console.log([modes[mode], placements[slot], ref, format, results[result], asset, ...detail].filter(Boolean).join(' · '));
    }
  }
}

try {
  const args = process.argv.slice(2);
  if (args[0] === '--inventory') printInventory();
  else if (args[0] === '--fingerprint') printFingerprint(args[1]);
  else if (args[0] === '--site') printPreview(args.slice(2), args[1] ?? '--site');
  else printPreview(args);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
