// 정본: [기간제 직접 광고 시험](../../SKY-ADS-CANON.md#기간제-직접-광고-시험)
import { readFileSync } from 'node:fs';
import { preview } from './sponsor-schedule.mjs';

const [date = '2027-01-03', file = new URL('./sponsor-example.json', import.meta.url)] = process.argv.slice(2);
const cities = { seoul: '서울', gwangju: '경기 광주' };
const modes = { explore: '둘러보기', battle: '아르고스 전투' };
const placements = { 'plane-banner': '비행기 현수막', 'digital-screen': '전광판', 'printed-board': '인쇄 광고판' };
const results = { sponsor: '계약 소재', demo: '데모', overlap: '겹침 · 데모', 'format-mismatch': '규격 불일치 · 데모', unsupported: '미지원', changed: '자리 또는 규격 변경' };
const states = { active: '승인 기간', pending: '승인 대기', revoked: '승인 취소', upcoming: '시작 전', expired: '만료' };

try {
  const rows = preview(JSON.parse(readFileSync(file, 'utf8')), date);
  console.log(date + ' (한국 날짜) · 기간제 광고 가상 소재 미리보기');
  console.log('비행기 현수막은 지도 카메라와 표시 조건을 충족할 때 보입니다.');
  for (const [key, city] of Object.entries(cities)) {
    console.log('\n' + city);
    for (const { city: _, mode, slot, ref, format, result, asset, candidates } of rows.filter(row => row.city === key)) {
      console.log([modes[mode], placements[slot], ref, format, results[result], asset].filter(Boolean).join(' · '));
      for (const c of candidates) {
        console.log('  ' + c.id + ' · ' + c.asset + ' · ' + c.starts + ' ~ ' + c.ends + ' 직전 · ' + c.days + '일 · ' + states[c.status]);
      }
    }
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
