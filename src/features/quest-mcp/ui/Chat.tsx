'use client'
// 정본: [웹 안 채팅](../../../../USER-LLM-CANON.md#웹-안-채팅)
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react'
import { metersBetween } from '@/entities/quest/distance'
import { roughPosition } from '@/entities/quest/position'
import { answerOf, requestProblem } from '@/shared/ui/request-problem'
import { cueAndLeave } from '@/shared/ui/sound'
import { within } from '@/shared/ui/within'

type Answer = { text: string; structured: Record<string, any> | null; isError: boolean }
type Card = { tool: 'join_course' | 'create_personal_course' | 'accept_mission' | 'submit_photo'; arguments: Record<string, any> }
type Item = { id: number; who: 'me' | 'ai'; text?: string; tool?: string; answer?: Answer; cards?: Card[]; handoff?: string }

/** Claude Desktop opens a new chat with the prompt filled in (support.claude.com, "Open Claude Desktop with a link"). Nothing like it is
 *  documented for a regular chat in the phone app or for ChatGPT, so those copy the question and open the app. */
const desktopClaude = (question: string) => 'claude://claude.ai/new?q=' + encodeURIComponent(question)
const onPhone = () => /iPhone|iPad|Android/u.test(navigator.userAgent)

// One id per opened chat, made at its first request and dropped when the chat closes, sent with its questions, buttons and cards so the
// server keeps them as one conversation ([AI 사용 기록](../../../../USER-LLM-CANON.md#ai-사용-기록)). An insecure origin has no randomUUID.
let conversation: string | null = null
const conversationId = () => conversation ??= globalThis.crypto?.randomUUID?.() ?? null

async function callTool(name: string, args: Record<string, unknown> = {}): Promise<Answer> {
  const response = await fetch('/api/chat/tools', { method: 'POST', signal: within(30), headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, arguments: args, conversation: conversationId() }) })
  if (!response.ok) return { text: response.status === 429 ? '요청이 너무 많습니다. 잠시 뒤 다시 누르세요.' : '도구를 부르지 못했습니다. 다시 누르세요.', structured: (await answerOf(response)) as Record<string, any>, isError: true }
  return response.json()
}

/** Same-site addresses become links inside the game; others open in a new tab. */
function Linked({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/[^\s)]+)/u)
  return <>{parts.map((part, index) => {
    if (!/^https?:\/\//u.test(part)) return part
    const url = new URL(part), here = url.origin === location.origin
    return <a key={index} href={here ? url.pathname + url.search + url.hash : part} {...!here && { target: '_blank', rel: 'noopener noreferrer' }}>
      {here ? '열기' : url.hostname}</a>
  })}</>
}

function MissionCard({ runId }: { runId: string }) {
  const [state, setState] = useState<'idle' | 'busy' | { offer: any } | { text: string; href?: string }>('idle')
  const key = useRef<string | null>(null)
  async function load() {
    setState('busy')
    try {
      const response = await fetch('/api/runs/' + runId + '/quests', { cache: 'no-store', signal: within(15) })
      if (!response.ok) return setState({ text: '미션을 읽지 못했습니다. 코스 화면에서 받으세요.', href: '/runs/' + runId })
      const result = await response.json()
      if (result.outcome === 'open') return setState({ text: '이미 받은 미션이 있습니다.', href: '/quests/' + result.issueId })
      if (result.outcome !== 'offer') return setState({ text: '지금 받을 미션이 없습니다.', href: '/runs/' + runId })
      setState({ offer: result.offer })
    } catch (error) {
      setState({ text: requestProblem(error) })
    }
  }
  async function accept(offer: any) {
    setState('busy')
    key.current ??= crypto.randomUUID()
    // The browser's position is asked for here, as on the course screen; the server accepts only the offer it signed.
    await roughPosition().catch(() => null)
    try {
      const response = await fetch('/api/runs/' + runId + '/quests', { method: 'POST', signal: within(15),
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key.current }, body: JSON.stringify({ offerToken: offer.offerToken }) })
      if (!response.ok) return setState({ text: '수락하지 못했습니다. 코스 화면에서 다시 수락하세요.', href: '/runs/' + runId })
      const issueId = (await response.json()).quest.issueId
      cueAndLeave('accept', () => location.assign('/quests/' + issueId))
    } catch (error) {
      setState({ text: requestProblem(error) })
    }
  }
  if (state === 'idle') return <button type="button" className="secondary" onClick={load}>미션 받기</button>
  if (state === 'busy') return <p role="status">확인 중</p>
  if ('offer' in state) return <div className="chat-card">
    <p><strong>{state.offer.place}</strong><br />{state.offer.action}</p>
    <p>제한 시간 {Math.round(state.offer.durationSeconds / 60)}분. 수락하면 시간이 시작됩니다.</p>
    <button type="button" onClick={() => accept(state.offer)}>수락하기</button>
  </div>
  return <p role="status">{state.text} {state.href && <a href={state.href}>열기</a>}</p>
}

/** A change to the account waits for the person: joining a course or making a personal course runs when the card is pressed. */
function ProposalCard({ card }: { card: Card }) {
  const [done, setDone] = useState<Answer | 'busy' | null>(null)
  // Accepting and photos use the game's own steps: 미션 받기 asks for the browser's position, the camera opens on the mission screen.
  if (card.tool === 'accept_mission') return <MissionCard runId={card.arguments.courseId} />
  if (card.tool === 'submit_photo') return card.arguments.issueId
    ? <p className="pair"><a className="button" href={'/quests/' + card.arguments.issueId + '#camera'}>카메라 열기</a></p>
    : done && done !== 'busy' ? <AnswerView tool="get_current_quest_brief" answer={done} />
    : <button type="button" disabled={done === 'busy'} onClick={async () => { setDone('busy'); setDone(await callTool('get_current_quest_brief', {})) }}>
      {done === 'busy' ? '확인 중' : '진행 중인 미션의 카메라 열기'}</button>
  const label = card.tool === 'join_course' ? '이 코스에 참가하기' : `개인 코스 만들기 · 장소 ${card.arguments.stops?.length ?? 0}곳`
  if (done && done !== 'busy') return <AnswerView tool={card.tool} answer={done} />
  return <div className="chat-card">
    {card.tool === 'join_course' && <p><a href={'/runs/' + card.arguments.courseId}>코스 보기</a></p>}
    <button type="button" disabled={done === 'busy'} onClick={async () => { setDone('busy'); setDone(await callTool(card.tool, card.arguments)) }}>
      {done === 'busy' ? '실행 중' : label}</button>
  </div>
}

function Course({ course }: { course: any }) {
  return <li>
    <p><a href={new URL(course.url).pathname}><strong>{course.name}</strong></a><br />
      {[course.places + '곳', course.distance, course.time, course.level, course.joined && `찾은 곳 ${course.found ?? 0}`].filter(Boolean).join(' · ')}</p>
    {course.joined ? <MissionCard runId={course.id} /> : <ProposalCard card={{ tool: 'join_course', arguments: { courseId: course.id } }} />}
  </li>
}

function AnswerView({ tool, answer }: { tool?: string; answer: Answer }) {
  const value = answer.structured
  if (answer.isError || !value) return <p><Linked text={answer.text} />{value?.code === 'SIGN_UP' && <> <a href="/signup?next=%2Fchat">회원가입</a></>}</p>
  if (tool === 'find_courses') return value.courses?.length ? <ul className="chat-list">{value.courses.map((course: any) => <Course key={course.id} course={course} />)}</ul>
    : <p>조건에 맞는 코스가 없습니다.</p>
  if (tool === 'get_current_quest_brief') return value.status === 'active_quest' ? <div className="chat-card">
    <p><strong>{value.place}</strong><br />{value.instructions}</p>
    <p className="pair"><a className="button" href={new URL(value.cameraUrl).pathname + '#camera'}>카메라 열기</a><a className="button secondary" href={new URL(value.url).pathname}>미션 열기</a></p>
  </div> : <p><Linked text={answer.text} /></p>
  if (tool === 'join_course') return <p>{value.already ? '이미 참가한 코스입니다.' : '참가했습니다.'} <MissionCard runId={value.courseId} /></p>
  if (tool === 'create_personal_course') return <p>개인 코스를 만들었습니다. <a href={new URL(value.url).pathname}>코스 열기</a></p>
  if (tool === 'nearby') return <ul className="chat-list">{value.places.map((place: any) => <li key={place.id}>
    <p><strong>{place.name}</strong> · {place.kind} · 약 {place.meters >= 1000 ? (place.meters / 1000).toFixed(1) + 'km' : Math.round(place.meters) + 'm'}</p>
    {place.mapUrl && <a href={new URL(place.mapUrl).pathname + new URL(place.mapUrl).search}>3D 지도</a>}
  </li>)}</ul>
  return <p><Linked text={answer.text} /></p>
}

function Handoff({ question }: { question: string }) {
  const phone = useSyncExternalStore(() => () => undefined, onPhone, () => true)
  const [told, setTold] = useState('')
  const copy = () => navigator.clipboard.writeText(question).then(() => setTold('질문을 복사했습니다. 앱에 붙여 넣으세요.'), () => setTold('복사하지 못했습니다. 질문을 직접 적어 주세요.'))
  return <div className="chat-card">
    <p>LocationQuest를 연결한 내 Claude나 ChatGPT에서 물어보면 그 앱이 코스를 찾아 답하고, 답의 링크를 누르면 이 게임으로 돌아옵니다. <a href="/account/ai">연결하는 법</a></p>
    <p className="pair">
      {phone ? <a className="button" href="https://claude.ai/" target="_blank" rel="noopener noreferrer" onClick={() => void copy()}>Claude에서 묻기</a>
        : <a className="button" href={desktopClaude(question)}>Claude 데스크톱에서 묻기</a>}
      <a className="button secondary" href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer" onClick={() => void copy()}>ChatGPT에서 묻기</a>
    </p>
    {told && <p role="status">{told}</p>}
  </div>
}

/** `engine` names the server engine that answers typed questions, or null while none has a key. */
export function Chat({ engine }: { engine: string | null }) {
  const [items, setItems] = useState<Item[]>([])
  const [busy, setBusy] = useState(false)
  const [draft, setDraft] = useState('')
  const next = useRef(0)
  useEffect(() => () => { conversation = null }, [])
  const add = (item: Omit<Item, 'id'>) => setItems(list => [...list, { ...item, id: next.current++ }])

  async function quick(label: string, run: () => Promise<{ tool: string; answer: Answer }>) {
    if (busy) return
    setBusy(true)
    add({ who: 'me', text: label })
    try {
      add({ who: 'ai', ...await run() })
    } catch (error) {
      add({ who: 'ai', text: requestProblem(error) })
    } finally {
      setBusy(false)
    }
  }

  const nearby = async () => {
    const [found, here] = await Promise.all([callTool('find_places', { areaCode: 'gyeongan' }), roughPosition().catch(() => null)])
    if (found.isError || !found.structured?.places) return { tool: 'find_places', answer: found }
    if (!here || here === 'silent') return { tool: 'find_places', answer: { ...found, structured: null, text: '현재 위치를 확인하지 못했습니다. 위치 권한을 켜고 다시 누르세요.' } }
    const places = found.structured.places.map((place: any) => ({ ...place, meters: metersBetween(here, place) })).sort((a: any, b: any) => a.meters - b.meters).slice(0, 5)
    return { tool: 'nearby', answer: { ...found, structured: { places } } }
  }

  async function ask(event: FormEvent) {
    event.preventDefault()
    const question = draft.trim()
    if (!question || busy) return
    setDraft('')
    add({ who: 'me', text: question })
    if (!engine) return add({ who: 'ai', text: '이 화면에서 답하는 AI는 아직 켜지지 않았습니다. 아래 빠른 단추를 쓰거나 내 AI 앱에서 물어보세요.', handoff: question })
    setBusy(true)
    try {
      const turns = [...items, { who: 'me', text: question }].filter(item => item.text).map(item => ({ role: item.who === 'me' ? 'user' : 'assistant', text: item.text }))
      const response = await fetch('/api/chat/answer', { method: 'POST', signal: within(120), headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ turns, conversation: conversationId() }) })
      if (!response.ok) return add({ who: 'ai', text: '답을 받지 못했습니다. 빠른 단추를 쓰거나 내 AI 앱에서 물어보세요.', handoff: question })
      const answer = await response.json()
      add({ who: 'ai', text: answer.text, cards: answer.cards })
    } catch (error) {
      add({ who: 'ai', text: requestProblem(error) })
    } finally {
      setBusy(false)
    }
  }

  const bubble = (item: Item): ReactNode => <li key={item.id} className={'bubble ' + item.who}>
    {item.text && <p><Linked text={item.text} /></p>}
    {item.answer && <AnswerView tool={item.tool} answer={item.answer} />}
    {item.cards?.map((card, index) => <ProposalCard key={index} card={card} />)}
    {item.handoff && <Handoff question={item.handoff} />}
  </li>

  return <div className="chat">
    <ol className="bubbles" aria-live="polite">
      <li className="bubble ai"><p>코스를 찾거나 진행 중인 미션을 확인하세요. 코스 참가와 미션 수락은 카드의 단추를 눌러야 실행됩니다.</p></li>
      {items.map(bubble)}
      {busy && <li className="bubble ai"><p role="status">확인 중</p></li>}
    </ol>
    <p className="chat-quick">
      <button type="button" className="secondary" disabled={busy} onClick={() => quick('코스 찾기', async () => ({ tool: 'find_courses', answer: await callTool('find_courses') }))}>코스 찾기</button>
      <button type="button" className="secondary" disabled={busy} onClick={() => quick('내 미션', async () => ({ tool: 'get_current_quest_brief', answer: await callTool('get_current_quest_brief') }))}>내 미션</button>
      <button type="button" className="secondary" disabled={busy} onClick={() => quick('근처 장소', nearby)}>근처 장소</button>
    </p>
    <form className="chat-input" onSubmit={ask}>
      <label className="sr" htmlFor="chat-question">질문</label>
      <input id="chat-question" value={draft} onChange={event => setDraft(event.target.value)} maxLength={500} placeholder="예: 1시간 안에 끝나는 쉬운 코스" autoComplete="off" />
      <button type="submit" disabled={busy || !draft.trim()}>보내기</button>
    </form>
  </div>
}
