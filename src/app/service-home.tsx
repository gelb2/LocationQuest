// 정본: [서비스 화면](../../design/UI-CANON.md#서비스-화면)
import { AiGuide } from '@/features/quest-mcp'
import { cityAreas, cityBattles, cityMaps, gameMode } from '@/shared/ui/city-maps'
import Link from '@/shared/ui/Link'
import { LineIcon } from '@/shared/ui/LineIcon'

type Course = { runId: string; name: string; places: number }

/** The first screen while the game is paused: the two city maps, the draft of the game mode, the participant's own courses, and how to connect an AI app. */
export function ServiceHome({ courses, mcp }: { courses: Course[] | null; mcp: string | null }) {
  return <div className="s-home">
    <section className="s-lead">
      <h1>공개 자료로 그린 경기도 광주시와 서울시</h1>
      <p>건물 외곽과 층수, 길과 물, 땅의 높이를 공공 자료에서 가져와 3D와 2D 지도로 그렸습니다.</p>
    </section>
    <nav className="s-cities" aria-label="도시 지도와 게임 모드">
      <a href={cityMaps.gwangju}><span className="s-city">경기도 광주시</span><span className="s-area">{cityAreas.gwangju}</span><LineIcon name="arrow" size={24} /></a>
      <a href={cityMaps.seoul}><span className="s-city">서울시</span><span className="s-area">{cityAreas.seoul}</span><LineIcon name="arrow" size={24} /></a>
      <a href={gameMode}><span className="s-city">게임 모드</span><span className="s-area">HT-03 3연장 초중전차 3D 시안</span><LineIcon name="arrow" size={24} /></a>
      <a href={cityBattles.gwangju}><span className="s-city">경기 광주 전투</span><span className="s-area">탱크가 스스로 싸우고, 이동 키나 조종 원판을 잡으면 직접 몬다</span><LineIcon name="arrow" size={24} /></a>
      <a href={cityBattles.seoul}><span className="s-city">서울 전투</span><span className="s-area">탱크가 스스로 싸우고, 이동 키나 조종 원판을 잡으면 직접 몬다</span><LineIcon name="arrow" size={24} /></a>
    </nav>
    {courses && courses.length > 0 && <section aria-labelledby="s-mine">
      <h2 id="s-mine">내 코스</h2>
      <ul className="s-rows">{courses.map(course => <li key={course.runId}>
        <Link href={'/runs/' + course.runId}><span>{course.name}</span><span className="s-area">장소 {course.places}곳</span><LineIcon name="arrow" /></Link>
      </li>)}</ul>
    </section>}
    {mcp && <AiGuide address={mcp} />}
  </div>
}
