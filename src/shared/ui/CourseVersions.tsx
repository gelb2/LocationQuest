const kst = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short' })

/** 저장한 판본의 목록. 불러온 값은 저장해야 지도에 나간다. */
export function CourseVersions<T extends { revision: number; createdAt: string; actorName: string | null }>({ versions, onLoad, onDefault }:
  { versions: T[]; onLoad: (version: T) => void; onDefault: () => void }) {
  return <section className="admin-panel course-group"><h2>저장한 기록</h2>
    <p className="course-note">불러온 값은 저장을 눌러야 나갑니다.</p>
    <ul className="course-versions">
      {versions.map((version, index) => <li key={version.revision}><span>{`${version.revision}번 · ${kst.format(new Date(version.createdAt))} · ${version.actorName ?? '이름 없음'}${index ? '' : ' · 지금 값'}`}</span>
        <button type="button" onClick={() => onLoad(version)}>불러오기</button></li>)}
      <li><span>기본값</span><button type="button" onClick={onDefault}>불러오기</button></li>
    </ul></section>
}
