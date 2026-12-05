import { browserName } from '@/shared/browser-name'
import type { Finding } from './checks'

/** What the person does in the game after the automatic check, and what they see when it worked. */
export const gameSteps = [
  { name: '코스 열기', how: '첫 화면에서 아직 참가하지 않은 코스의 ‘참가하기’를 누르면 첫 미션이 나옵니다.' },
  { name: '미션 수락', how: '‘미션 수락’을 누르면 남은 시간이 나옵니다. 멀다는 안내가 나오면 한 번 더 누릅니다.' },
  { name: '사진 제출', how: '‘카메라 열기’, ‘사진 찍기’, ‘사진 제출’을 누르면 ‘사진 접수’가 나옵니다.' },
  { name: '건너뛰기', how: '‘다음 미션 보기’에서 미션을 수락하고 맨 아래 ‘이 장소 건너뛰기’에서 이유를 고른 뒤 ‘건너뛰기’를 누르면 ‘건너뜀’이 나옵니다.' },
  { name: '촬영 지점 수락', how: '촬영 지점 15m 안에서 ‘미션 수락하고 카메라 열기’를 누르면 카메라가 바로 열립니다. 현장에서만 합니다.', away: true },
] as const

export type Tried = '됨' | '안 됨' | '못 해 봄'

export const answers = (step: (typeof gameSteps)[number]): Tried[] => 'away' in step ? ['됨', '안 됨', '못 해 봄'] : ['됨', '안 됨']

const worst = (findings: Finding[]) => findings.some(item => item.result === '문제') ? '문제' : '정상'
const number = (finding: Finding | undefined, pattern: RegExp) => finding?.found.match(pattern)?.[1]

/** One line to send: the phone, the count of problems, each automatic check in short and each game step as answered. */
export function summary(agent: string, findings: Finding[], tried: Partial<Record<string, Tried>>) {
  const named = (name: string) => findings.find(item => item.name === name)
  const short = (name: string, label = name) => named(name) && `${label} ${named(name)!.result}`
  const location = named('위치'), error = number(location, /오차 (\d+)m/u)
  const map = findings.filter(item => item.name.startsWith('3D')), frames = map.map(item => number(item, /p95 ([\d.]+)ms/u)).filter(Boolean)
  const problems = findings.filter(item => item.result === '문제').length + gameSteps.filter(step => tried[step.name] === '안 됨').length
  return ['LocationQuest 점검', browserName(agent).name, `문제 ${problems}`,
    named('브라우저')?.result === '문제' && '브라우저 문제',
    short('카메라'), short('사진 저장'), location && `위치 ${location.result}${error ? ` 오차 ${error}m` : ''}`,
    map.length > 0 && `3D 지도 ${worst(map)}${frames.length ? ` p95 ${frames.join('·')}ms` : ''}`,
    named('저장 공간')?.result === '문제' && '저장 공간 문제',
    ...gameSteps.map(step => `${step.name} ${tried[step.name] ?? '안 해 봄'}`)].filter(Boolean).join(' · ')
}
