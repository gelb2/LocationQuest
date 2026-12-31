import type { DistrictsStatus } from '../districts/status.server'

const kst = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short' })
const count = new Intl.NumberFormat('ko-KR')
const usd = new Intl.NumberFormat('ko-KR', { style: 'currency', currency: 'USD', maximumFractionDigits: 8 })

/** 서울 25개 자치구의 행사를 자치구별로 언제 몇 건 받았는지. */
export function DistrictStatus({ status }: { status: DistrictsStatus | undefined }) {
  return <section>
    <h2>서울 자치구 소식</h2>
    {!status ? <p>아직 올린 소식이 없습니다.</p> : <>
      <p>{`마지막 실행 ${kst.format(new Date(status.ran))} · 행사 ${status.events}건 · 가 볼 곳 ${status.places}곳 · 새로 옮긴 글 ${status.translated.texts}개(남은 글 ${status.translated.left}개)`}</p>
      {status.run && <p>{`수집 ${status.run.status === 'succeeded' ? '온전함' : `온전하지 않음(오류 ${status.run.errors}건)`} · 새 글 ${status.run.discovered}건 · 바뀐 글 ${status.run.changed}건 · 그대로인 글 ${status.run.unchanged}건 · 요청 ${status.asked}번`}</p>}
      <h3>Gemini 번역 사용량</h3>
      {status.ai ? <p>{`${status.ai.day} (한국 시각) · 호출 ${count.format(status.ai.calls)}회 · 입력 토큰 ${count.format(status.ai.inputTokens)}개 · 출력 토큰 ${count.format(status.ai.outputTokens)}개 · 예상 비용 ${usd.format(status.ai.costUsd)} (USD)`}
        {status.ai.model && <><br />{`마지막 호출 모델 ${status.ai.model}`}</>}
      </p> : <p>번역 사용량 기록이 없습니다.</p>}
      <p><a href="/ko/seoul">공개 화면 보기</a></p>
      {status.problems.length > 0 && <ul className="operator-list">{status.problems.map(problem => <li key={problem}><strong>{problem}</strong></li>)}</ul>}
      {status.sourceFailures.length > 0 && <>
        <h3>출처별 수집 실패</h3>
        <ul className="operator-list">{status.sourceFailures.map(source => <li key={source.id}>
          <strong>{source.name === source.id ? source.id : `${source.name} (${source.id})`}</strong>
          <div>{`마지막 확인 ${source.checked ?? '기록 없음'} · 마지막으로 받은 날 ${source.fresh ?? '기록 없음'}`}</div>
          <ul>{source.messages.map((message, index) => <li key={index}>{message}</li>)}</ul>
        </li>)}</ul>
      </>}
      <ul className="operator-list">{status.rows.map(row => <li key={row.id}>
        <a href={'/ko/seoul' + (row.id && '/' + row.id)}>{row.name}</a>
        <div>{`싣는 행사 ${row.events}건`}</div>
        {row.sources.map(source => <div key={source.id}>{`${source.by} · 목록 ${source.listed}건 · 열리는 행사 ${source.open}건 · 마지막으로 받은 날 ${source.fresh ?? '없음'}`}</div>)}
        {row.closed.map(line => <div key={line}>{`읽지 않음 · ${line}`}</div>)}
      </li>)}</ul>
    </>}
  </section>
}
