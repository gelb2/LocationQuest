// 정본 [브랜치 관리](../../BRANCH-MANAGEMENT.md)
// 서버가 없어도 수치와 축소 사진을 한 파일에서 본다. 원본 링크는 같은 폴더상의 증거로만 연결한다.
import sharp from 'sharp';
import { join } from 'node:path';
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { matrix, phases } from './compare.mjs';

const labels = {
  menu: '첫 화면', explore: '둘러보기', swipe: '한 번 이동', 'return-menu': '메인 복귀', shop: '상점', route: '경로 선택',
  opening: '오프닝', battle: '전투', pause: '일시정지', 'exit-menu': '전투 종료',
  noon: '한낮', sunset: '해질녘', night: '밤', repeat: '한낮 복귀',
  phone: '휴대폰', tablet: '태블릿', desktop: '데스크톱', chrome: 'Chrome', webkit: 'WebKit',
  lap: '전투 주행', sights: '전투 시야', walk: '지도 이동', stream: '지도 교체',
  pass: '통과', review: '비교 필요', fail: '실패',
};
const titles = {
  'late-opening': '출발 뒤 대기 1초 이상 증가', 'late-skip': '건너뛰기 대기 1초 이상 증가',
  'different-camera': '시점 차이', 'temporary-budget-overrun': '일시 초과',
  'sustained-budget-overrun': '지속 초과', 'stalls-over-50ms': '50ms 초과',
  'slower-frames': '프레임 지연', 'slower-p95': '느린 구간 증가',
  'insufficient-samples': '표본 부족', 'invalid-before-intervals': '기준 누락', 'invalid-after-intervals': '후보 누락',
  'mostly-dark': '검은 영역 증가', 'exposure-shift': '밝기 차이', 'detail-loss': '대비 감소',
  'local-detail-loss': '부분 대비 감소', 'changed-pixels': '화소 차이', 'size-mismatch': '크기 불일치',
  'blank-baseline': '빈 기준 화면', 'unexpected-black': '검은 화면', 'unexpected-transparent': '투명 화면', 'unexpected-blank': '단색 화면',
};
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = (v, digits = 1) => Number.isFinite(v) ? v.toLocaleString('ko-KR', { maximumFractionDigits: digits }) : '—';
const title = key => key.split('-').map(k => labels[k] ?? esc(k)).join(' · ');
const reason = info => (info?.reasons || []).map(name => esc(titles[name] || name)).join(' · ');
const tag = key => '<span class="tag ' + key + '">' + (labels[key] || '미실행') + '</span>';
const table = (head, rows) => '<div class="scroll"><table><thead><tr>' +
  head.map(h => '<th>' + h + '</th>').join('') + '</tr></thead><tbody>' +
  rows.map(row => '<tr>' + row.map(c => '<td>' + c + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
const trend = (a, b, digits) => fmt(a, digits) + ' → <strong>' + fmt(b, digits) + '</strong>';
const line = (label, value) => '<div class="stat"><small>' + label + '</small><strong>' + value + '</strong></div>';
const issueList = errors => errors.length ? '<p class="notice">' + errors.map(esc).join(' · ') + '</p>' : '';

async function preview(root, key, phase, which, label) {
  const path = [which, key, phase + '.png'].join('/');
  try {
    const jpg = await sharp(join(root, path)).resize({ width: 600, withoutEnlargement: true }).jpeg({ quality: 89 }).toBuffer();
    return '<a class="photo" href="' + path + '" target="_blank"><span>' + label + '</span>' +
      '<img loading="lazy" alt="' + label + ' ' + labels[phase] + '" src="data:image/jpeg;base64,' + jpg.toString('base64') + '"></a>';
  } catch { return '<div class="photo">' + label + ' 원본 없음</div>'; }
}

async function gallery(out, pair) {
  const cards = [];
  for (const phase of [...phases.slice(10), ...phases.slice(0, 10)]) {
    const item = pair.images[phase];
    const images = await Promise.all([preview(out, pair.key, phase, 'before', '이전'), preview(out, pair.key, phase, 'after', '현재')]);
    const values = item?.changedRatio != null ? '달라진 화소 ' + fmt(item.changedRatio * 100, 3) +
      '%　·　대비 ' + trend(item.before.detail, item.after.detail, 2) + '　·　밝기 ' +
      trend(item.before.meanLuma, item.after.meanLuma) : '사진 비교 불가';
    cards.push('<article><h4>' + labels[phase] + ' ' + tag(item?.decision) + '</h4><div class="pair">' +
      images.join('') + '</div><p>' + values + '</p><small>' + (item?.aligned ? '시점 일치' : '시점 확인 필요') +
      '　' + reason(item) + '</small></article>');
  }
  return '<details><summary>사진 ' + phases.length + '쌍 보기</summary><p>사진을 누르면 같은 폴더의 원본 PNG가 열립니다.</p>' + cards.join('') + '</details>';
}

async function device(out, pair) {
  const [a, b] = pair.runs, name = title(pair.key);
  const checks = (b?.assertions ?? []).filter(c => c.ok).length;
  const action = b?.gesture?.input === 'single-touch' ? '터치 1점' : b?.gesture?.input === 'mouse-on-touch' ? '터치 화면 크기에서 마우스 이동' : '마우스 이동';
  const reasons = pair.errors.concat(...pair.runs.map(r => r?.errors ?? []));
  const metrics = ['explore', 'opening', 'battle'].map(phase => {
    const info = pair.frames[phase], x = info?.before, y = info?.after;
    return [labels[phase], trend(x?.fps, y?.fps), trend(x?.p95, y?.p95), trend(x?.max, y?.max),
      trend(x?.stalls, y?.stalls, 0), tag(info?.decision) + ' ' + reason(info)];
  });
  const load = ['마지막 자산 수신 후 출발까지', '출발 → 오프닝 시작', '시작 → 첫 화면 갱신', '시작 → 준비 완료'];
  const times = ['lead', 'start', 'frame', 'ready'].map((key, i) => [load[i], fmt(a?.opening?.[key]), fmt(b?.opening?.[key])]);
  return '<section id="' + pair.key + '"><h2>' + name + ' ' + tag(pair.decision) + '</h2>' +
    '<p>' + esc(b?.version) + '　' + fmt(b?.screen?.width) + ' × ' + fmt(b?.screen?.height) + '　·　' + action +
    '　·　현재 동작 ' + fmt(checks) + ' / ' + fmt(b?.assertions?.length) + '</p>' +
    issueList(reasons) + table(['장면', '초당 장수', 'p95 (ms)', '최대 (ms)', '50ms 초과', '판정'], metrics) +
    '<h3>출발 대기</h3>' + table(['구간', '이전 (ms)', '현재 (ms)'], times) +
    '<p>한낮에 같은 판을 다시 찍었을 때의 화소 차이는 이전 ' + fmt(pair.repeat?.[0]?.changedRatio * 100, 3) +
    '%, 현재 ' + fmt(pair.repeat?.[1]?.changedRatio * 100, 3) + '%입니다.</p>' +
    await gallery(out, pair) + '</section>';
}

export async function report(result, out, supplement = '') {
  const { versions, checks, drawing, pairs, decision, errors } = result;
  const all = Object.values(checks);
  const count = key => all.reduce((n, row) => n + (row[key] ?? 0), 0);
  const active = pairs.filter(p => p.runs[1]?.passed).length;
  const issues = drawing?.parts?.reduce((n, row) => n + (row.view?.found?.length ?? 0), 0);
  const badges = [line('자동 시험 통과', fmt(count('pass')) + ' / ' + fmt(count('tests'))),
    line('현재 화면 동작 통과', active + ' / ' + matrix.length),
    line('그리기 경고', fmt(issues) + '건'), line('사진 비교', fmt(pairs.reduce((sum, pair) => sum + Object.keys(pair.images).length, 0)) + '쌍')];
  const pages = [];
  for (const key of matrix) {
    const pair = pairs.find(p => p.key === key);
    if (pair) pages.push(await device(out, pair));
    else pages.push('<section id="' + key + '"><h2>' + title(key) + ' · 미실행</h2></section>');
  }
  const unitRows = ['map', 'tools'].map(key => {
    const row = checks[key];
    return ['<a href="' + key + '.log">' + (key === 'map' ? '지도·전투' : '검사 도구') + '</a>', fmt(row?.files),
      fmt(row?.pass), fmt(row?.fail), fmt(row?.skipped), tag(row ? row.passed ? 'pass' : 'fail' : '')];
  });
  const drawRows = (drawing?.parts ?? []).map(p => {
    const errors = p.view?.found?.map(r => esc(r.label ?? r.kind) + ' ' + esc(r.why));
    return [labels[p.device], labels[p.part], fmt(errors?.length), errors?.join('<br>') || esc(p.error) || '경고 없음'];
  });
  const stamp = new Date(result.finished).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' });
  const html = '<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>LocationQuest 개발판 검사</title><style>' + await readFile(new URL('report.css', import.meta.url), 'utf8') +
    '</style><body><main><header><div class="eyebrow">LOCATIONQUEST　/　DEVELOP　　' + esc(stamp) + ' KST</div>' +
    '<h1>개발판 검사 결과　' + tag(decision) + '</h1><p>이전 <code>' + esc(versions[0].slice(0, 9)) +
    '</code> → 현재 <code>' + esc(versions[1].slice(0, 9)) + '</code></p><div class="stats">' + badges.join('') +
    '</div></header><nav><a href="#summary">검사 내역</a>' + matrix.map(k => '<a href="#' + k + '">' + title(k) + '</a>').join('') +
    '</nav>' + supplement + '<section id="summary"><h2>검사 내역</h2>' + issueList(errors.map(e => e.label + ' ' + e.message)) +
    table(['범위', '파일', '통과', '실패', '건너뜀', '판정'], unitRows) + issueList(all.flatMap(s => s.failures ?? [])) +
    '<h3>그리기 경고</h3>' + table(['조건', '장면', '건수', '결과'], drawRows) +
    '<h3>수치 읽는 법</h3><p>맥에서 실행한 웹 비교입니다. 기기 이름은 화면 크기를 가리킵니다. 지도와 전투는 장면을 그린 브라우저 프레임 사이의 시간, 오프닝은 5초간 화면 갱신 간격을 잽니다. 실제 기기의 GPU 완료나 디스플레이 표시는 별도입니다.</p>' +
    '<p>휴대폰·태블릿 기준은 40fps, 데스크톱은 60fps입니다. p95는 간격의 95백분위입니다. 사진은 원본에서 한 채널이라도 8단계 이상 차이 나는 화소를 셉니다. 밝기가 비슷하고 이웃 화소의 대비가 20% 이상 줄면 따로 표시합니다. 애니메이션과 시각 표시도 차이에 포함됩니다.</p>' +
    '<p><a href="result.json">전체 수치</a>　·　<a href="drawing/scenes.json">그리기 기록</a></p></section>' +
    pages.join('') + '<footer>LocationQuest · 로컬 개발판 비교</footer></main></body></html>';
  await writeFile(join(out, 'index.html'), html);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const folder = process.argv[2];
  await report(JSON.parse(await readFile(join(folder, 'result.json'), 'utf8')), folder);
}
