import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Metadata } from 'next'
import seoulSources from '../../shared/licenses/seoul-sources.json'
import timelapse from '../../shared/licenses/timelapse-mit.json'
import catalog from '../../shared/licenses/map.json'
import software from '../../shared/licenses/software.json'
import notices from '../../shared/licenses/notices.json'

// 정본: [지형 데이터·렌더러 인계](../../../design/TERRAIN-DATA-CANON.md) · [PRD LQ-05](../../../PRD.md#첫-시험-범위)
export const metadata: Metadata = { title: '오픈소스라이선스', description: 'LocationQuest의 지도에 쓴 자료의 출처와 라이선스, 웹에 쓴 오픈소스입니다.' }

// Read when the page is built, from the project folder: the web's package file and the 3D map's. Fixed paths keep the trace to these two files.
function packages(path: string): Record<string, string>[] {
  try {
    const { dependencies, devDependencies } = JSON.parse(readFileSync(path, 'utf8'))
    return [dependencies, devDependencies]
  } catch {
    return []  // A build without that folder lists what it has.
  }
}
const versions: Record<string, string | undefined> = Object.assign({},
  ...packages(join(process.cwd(), 'package.json')), ...packages(join(process.cwd(), 'game-map', 'package.json')))

export default function Licenses() {
  return <article className="sheet licenses">
    <h1>오픈소스라이선스</h1>
    <h2>지도 자료</h2>
    <ul className="credits">{catalog.data.map(item => <li key={item.name}>
      <strong>{item.name}</strong><br /><a href={item.url}>{item.from}</a> · {item.license}
    </li>)}</ul>
    <h2>서울 지도 자료</h2>
    <ul className="credits">{seoulSources.map(item => <li key={item.name}>
      <strong>{item.name}</strong><br /><a href={item.url}>{item.from}</a> · {item.license}{item.edition && ` · ${item.edition}`}
    </li>)}</ul>
    <p lang="en">{catalog.copernicus}</p>
    <h2>행사와 명소</h2>
    <ul className="credits">{catalog.events.map(item => <li key={item.url}>
      <strong>{item.name}</strong><br /><a href={item.url}>{item.from}</a> · {item.license}
    </li>)}</ul>
    <h2>오픈소스</h2>
    <ul className="credits">{software.filter(item => versions[item.pkg]).map(item => <li key={item.pkg}>
      <strong>{item.name}</strong> {versions[item.pkg]}<br />{item.use} · {item.license}
    </li>)}<li><strong>Three.js</strong> r128<br />게임 모드 시안 · MIT</li>
      <li><strong>{timelapse.name}</strong><br /><a href={timelapse.url}>{timelapse.from}</a> · MIT
        <details><summary>MIT 라이선스 전문</summary>{timelapse.license.split('\n\n').map(part => <p lang="en" key={part}>{part}</p>)}</details></li></ul>
    <p>Barlow Condensed · SIL Open Font License 1.1</p>
    {Object.entries(notices).map(([name, text]) => <details key={name}>
      <summary>{name}</summary><p lang="en" style={{ whiteSpace: 'pre-wrap' }}>{text}</p>
    </details>)}
  </article>
}
