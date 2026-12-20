import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Metadata } from 'next'
import seoulSources from './seoul-sources.json'
import timelapse from './timelapse-mit.json'

// 정본: [지형 데이터·렌더러 인계](../../../design/TERRAIN-DATA-CANON.md) · [PRD LQ-05](../../../PRD.md#첫-시험-범위)
// The notices the map data licenses ask for, moved off the first screen (사용자 지시 2026-12-06). The 3D map keeps its own source panel.
export const metadata: Metadata = { title: '오픈소스·지도 자료 라이선스', description: 'LocationQuest의 지도에 쓴 자료의 출처와 라이선스, 웹에 쓴 오픈소스입니다.' }

const data: { name: string; from: string; license: string; url: string }[] = [
  { name: '광주시 공간정보(도로경계선, 교량, 하천구역, 자전거도로, 가로수, 건축물대장 등)', from: '경기도 광주시 · 공공데이터포털', license: '이용허락범위 제한 없음', url: 'https://www.data.go.kr/data/15120675/fileData.do' },
  { name: '서울시 공간정보(등고선, 가로수, 교량, 가로등, 신호등 부착대, 도로표지, 횡단보도, 도시계획시설(도로), 소방용수)', from: '서울특별시 · 서울 열린데이터광장', license: '이용허락범위 제한 없음', url: 'https://data.seoul.go.kr/' },
  { name: 'GIS건물통합정보', from: '국토교통부 · 브이월드', license: 'CC BY(출처 표시)', url: 'https://www.vworld.kr/dtmk/dtmk_ntads_s002.do?svcCde=NA&dsId=18' },
  { name: '전국 버스정류장 위치정보', from: '국토교통부 · 공공데이터포털', license: '이용허락범위 제한 없음', url: 'https://www.data.go.kr/data/15067528/fileData.do' },
  { name: '상가(상권)정보', from: '소상공인시장진흥공단 · 공공데이터포털', license: '이용허락범위 제한 없음', url: 'https://www.data.go.kr/data/15083033/fileData.do' },
  { name: '행정동 경계', from: '통계청 SGIS(공공누리 제1유형) · vuski/admdongkor', license: 'CC BY 4.0', url: 'https://github.com/vuski/admdongkor' },
  { name: '길, 물길, 건물 이름', from: '© OpenStreetMap 기여자', license: 'ODbL 1.0', url: 'https://www.openstreetmap.org/copyright' },
  { name: '주변 건물', from: 'Overture Maps Foundation', license: 'ODbL 1.0 · CC BY 4.0', url: 'https://docs.overturemaps.org/attribution/' },
  { name: '토지 피복', from: '© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium', license: 'CC BY 4.0', url: 'https://esa-worldcover.org/en' },
  { name: '지형 높이', from: 'Copernicus DEM GLO-30', license: 'Copernicus DEM GLO-30 Public', url: 'https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM' },
]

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

/** What the web and the map carry, by the package files: name, use, license. The version comes from the package file itself. */
const software: { name: string; pkg: string; use: string; license: string }[] = [
  { name: 'Next.js', pkg: 'next', use: '웹 화면과 서버', license: 'MIT' },
  { name: 'React', pkg: 'react', use: '웹 화면', license: 'MIT' },
  { name: 'React DOM', pkg: 'react-dom', use: '웹 화면', license: 'MIT' },
  { name: 'Three.js', pkg: 'three', use: '3D 지도', license: 'MIT' },
  { name: 'noble-hashes', pkg: '@noble/hashes', use: '3D 지도 파일 확인', license: 'MIT' },
  { name: 'node-postgres', pkg: 'pg', use: '데이터베이스 연결', license: 'MIT' },
  { name: 'Drizzle ORM', pkg: 'drizzle-orm', use: '데이터베이스 구조 관리', license: 'Apache-2.0' },
  { name: 'Drizzle Kit', pkg: 'drizzle-kit', use: '데이터베이스 구조 관리', license: 'MIT' },
  { name: 'Zod', pkg: 'zod', use: '요청 값 검사', license: 'MIT' },
  { name: 'sharp', pkg: 'sharp', use: '사진 미리보기', license: 'Apache-2.0. 함께 배포하는 libvips는 LGPL-3.0-or-later' },
  { name: 'Vercel Blob', pkg: '@vercel/blob', use: '사진 저장', license: 'Apache-2.0' },
  { name: 'openid-client', pkg: 'openid-client', use: 'SNS 로그인', license: 'MIT' },
  { name: 'MCP TypeScript SDK', pkg: '@modelcontextprotocol/sdk', use: 'AI 앱 연결', license: 'MIT' },
  { name: 'Vite', pkg: 'vite', use: '3D 지도 만들기', license: 'MIT' },
  { name: 'TypeScript', pkg: 'typescript', use: '코드 검사와 변환', license: 'Apache-2.0' },
]

export default function Licenses() {
  return <article className="sheet licenses">
    <h1>오픈소스·지도 자료 라이선스</h1>
    <h2>지도 자료</h2>
    <ul className="credits">{data.map(item => <li key={item.name}>
      <strong>{item.name}</strong><br /><a href={item.url}>{item.from}</a> · {item.license}
    </li>)}</ul>
    <h2>서울 건물 자료</h2>
    <ul className="credits">{seoulSources.map(item => <li key={item.credit}>
      <strong>{item.credit}</strong>{item.edition && <><br />{item.edition}</>}
    </li>)}</ul>
    <p lang="en">Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.</p>
    <h2>오픈소스</h2>
    <ul className="credits">{software.filter(item => versions[item.pkg]).map(item => <li key={item.pkg}>
      <strong>{item.name}</strong> {versions[item.pkg]}<br />{item.use} · {item.license}
    </li>)}<li><strong>Three.js</strong> r128<br />게임 모드 시안 · MIT</li>
      <li><strong>{timelapse.name}</strong><br /><a href={timelapse.url}>{timelapse.from}</a> · 3D 지도의 타임랩스 바가 본뜬 코드 · MIT
        <details><summary>MIT 라이선스 전문</summary>{timelapse.license.split('\n\n').map(part => <p lang="en" key={part}>{part}</p>)}</details></li></ul>
    <p>숫자 글꼴 Barlow Condensed · SIL Open Font License 1.1</p>
  </article>
}
