import { cameraProblem, openBackCamera, photoFrom } from '@/entities/evidence/camera'
import { distanceLabel, metersBetween, type Spot } from '@/entities/quest/distance'
import { browserName } from '@/shared/browser-name'
import { tooMany } from '@/shared/ui/too-many'
import { within } from '@/shared/ui/within'

/** `참고` is something this phone simply does not have, so there is nothing to fix. */
export type Finding = { name: string; result: '정상' | '문제' | '참고'; found: string; next?: string }

const pause = (seconds: number) => new Promise(resolve => setTimeout(resolve, seconds * 1000))
const since = (began: number) => ((performance.now() - began) / 1000).toFixed(1) + '초'
const otherBrowser = 'Safari나 Chrome에서 여세요.'

export function checkBrowser(): Finding {
  const { name, inApp } = browserName(navigator.userAgent)
  return { name: '브라우저', result: inApp ? '문제' : '정상', found: name, next: inApp ? '더보기 메뉴에서 ‘다른 브라우저로 열기’를 누르고 다시 점검하세요.' : undefined }
}

export function checkVibration(): Finding {
  return navigator.vibrate?.(300) ? { name: '진동', result: '정상', found: '울림', next: '느껴지지 않으면 휴대폰의 진동 설정을 켜세요.' }
    : { name: '진동', result: '참고', found: '이 브라우저는 지원하지 않음' }
}

/** The first opening waits for the permission. The second one is timed. */
export async function checkCamera(video: HTMLVideoElement): Promise<{ finding: Finding; photo?: Blob }> {
  let stream: MediaStream | undefined
  const stop = () => stream?.getTracks().forEach(track => track.stop())
  try {
    stream = await openBackCamera()
    stop()
    const began = performance.now()
    stream = await openBackCamera()
    video.srcObject = stream
    await video.play()
    while (!video.videoWidth) await pause(0.05)
    const took = since(began), { facingMode } = stream.getVideoTracks()[0].getSettings(), { videoWidth: width, videoHeight: height } = video
    await pause(1)
    const photo = await photoFrom(video) ?? undefined, back = facingMode === 'environment', large = Math.max(width, height) >= 1200
    return { photo, finding: {
      name: '카메라', result: back && large ? '정상' : '문제', found: `${back ? '뒤쪽' : facingMode === 'user' ? '앞쪽' : '방향 모름'}, ${width}×${height}, ${took}`,
      next: !back ? '맨 아래 사진에 휴대폰 뒤쪽이 찍혔는지 확인하세요.' : large ? undefined : '사진이 작아 표지판 글자가 흐릴 수 있습니다. ' + otherBrowser,
    } }
  } catch (error) {
    return { finding: { name: '카메라', result: '문제', found: '열리지 않음', next: cameraProblem(error) } }
  } finally {
    stop()
    video.srcObject = null
  }
}

/** Sends the photo the way a mission does. The server removes it after the inspection. */
export async function checkPhoto(photo?: Blob): Promise<Finding> {
  const problem = (found: string, next: string): Finding => ({ name: '사진 저장', result: '문제', found, next })
  if (!photo) return problem('찍은 사진이 없음', '카메라를 켜고 다시 점검하세요.')
  const began = performance.now()
  try {
    const response = await fetch('/api/check', { method: 'POST', body: photo, signal: within(60) })
    if (response.status === 429) return problem('요청이 너무 많음', tooMany)
    if (!response.ok) return problem('서버가 저장하지 못함', '잠시 뒤 다시 점검하세요. 계속 같으면 결과를 복사해 운영자에게 보내세요.')
    const { readable, blank } = await response.json() as { readable: boolean; blank: boolean }
    if (!readable) return problem('서버가 사진을 읽지 못함', otherBrowser)
    if (blank) return problem('한 가지 색뿐인 사진', '렌즈를 가리지 말고 다시 점검하세요.')
    return { name: '사진 저장', result: '정상', found: `${Math.round(photo.size / 1024)}KB, ${since(began)}` }
  } catch {
    return problem('보내지 못함', '인터넷 연결을 확인하고 다시 점검하세요.')
  }
}

function ask(options: PositionOptions) {
  return new Promise<GeolocationPosition | GeolocationPositionError | null>(resolve => {
    setTimeout(resolve, 40_000, null)
    navigator.geolocation.getCurrentPosition(resolve, resolve, options)
  })
}

/** Any old reading answers the permission question. Then the first new one is timed, and the best of the next ten seconds is kept. */
export async function checkLocation(spots: (Spot & { name: string })[]): Promise<Finding> {
  const problem = (found: string, next: string): Finding => ({ name: '위치', result: '문제', found, next })
  const settings = '휴대폰 설정에서 이 브라우저의 위치와 ‘정확한 위치’를 켜세요.'
  if (!('geolocation' in navigator)) return problem('브라우저가 지원하지 않음', otherBrowser)
  const asked = await ask({ maximumAge: Infinity, timeout: 20_000 })
  if (!asked) return problem('브라우저가 답하지 않음', otherBrowser)
  if ('code' in asked && asked.code === asked.PERMISSION_DENIED) return problem('권한이 꺼짐', settings)
  const began = performance.now()
  const first = await ask({ enableHighAccuracy: true, maximumAge: 0, timeout: 30_000 }), took = since(began)
  if (!first || 'code' in first) return problem(took + ' 동안 찾지 못함', '하늘이 보이는 곳에서 다시 점검하세요.')
  let { coords } = first
  const watch = navigator.geolocation.watchPosition(next => {
    if (next.coords.accuracy < coords.accuracy) ({ coords } = next)
  }, () => undefined, { enableHighAccuracy: true, maximumAge: 0 })
  for (let left = 20; left && coords.accuracy > 10; left -= 1) await pause(0.5)
  navigator.geolocation.clearWatch(watch)
  const [nearest] = spots.map(spot => ({ name: spot.name, meters: metersBetween(coords, spot) })).sort((a, b) => a.meters - b.meters)
  const accuracy = Math.round(coords.accuracy)
  const found = `${took}, 오차 ${accuracy}m` + (nearest ? `, 가장 가까운 촬영 지점 ${nearest.name} ${distanceLabel(nearest.meters)}` : '')
  return accuracy <= 30 ? { name: '위치', result: '정상', found } : problem(found, accuracy > 1000 ? settings : '하늘이 보이는 곳에서 다시 점검하세요. 오차가 30m를 넘으면 사진이 바로 확인되지 않습니다.')
}

/** Opens the real map in the frame, then zooms in and out for four seconds while counting the frames it shows. */
export async function checkMap(frame: HTMLIFrameElement): Promise<Finding> {
  const began = performance.now(), problem = (found: string, next: string): Finding => ({ name: '3D 지도', result: '문제', found, next })
  if (!document.createElement('canvas').getContext('webgl2')) return problem('브라우저가 지원하지 않음', '지도 화면에서 2D를 고르세요.')
  frame.src = '/game-map/index.html?view=3d'
  while (!frame.contentDocument?.querySelector('#scene[data-mode="3d"]')) {
    if (performance.now() - began > 60_000 || frame.contentDocument?.querySelector('#overlay:not([hidden]) > button')) {
      return problem(since(began) + ' 동안 열리지 않음', '인터넷 연결을 확인하고 다른 앱을 닫은 뒤 다시 점검하세요.')
    }
    await pause(0.1)
  }
  const opened = since(began), view = frame.contentWindow!, started = performance.now()
  let frames = 0
  const count = () => {
    frames += 1
    view.requestAnimationFrame(count)
  }
  view.requestAnimationFrame(count)
  for (const button of ['zoom-in', 'zoom-in', 'zoom-out', 'zoom-out']) {
    view.document.getElementById(button)?.click()
    await pause(1)
  }
  const pace = Math.round(frames / (performance.now() - started) * 1000), found = `${opened}에 열림, 초당 ${pace}장면`
  return pace >= 20 ? { name: '3D 지도', result: '정상', found } : problem(found, '다른 앱을 닫고 다시 점검하세요. 그래도 끊기면 지도 화면에서 2D를 고르세요.')
}

export async function checkStorage(): Promise<Finding> {
  const problem = (found: string, next: string): Finding => ({ name: '저장 공간', result: '문제', found, next })
  if (!navigator.cookieEnabled) return problem('쿠키가 꺼짐', '브라우저 설정에서 쿠키를 켜야 참가할 수 있습니다.')
  const { quota, usage = 0 } = await navigator.storage?.estimate?.().catch(() => undefined) ?? {}
  if (!quota) return { name: '저장 공간', result: '참고', found: '이 브라우저는 알려 주지 않음' }
  const free = Math.round((quota - usage) / 1024 ** 2), found = free >= 1024 ? (free / 1024).toFixed(1) + 'GB' : free + 'MB'
  return free >= 100 ? { name: '저장 공간', result: '정상', found } : problem(found, '안 쓰는 앱이나 사진을 지우세요. 비공개 창이면 일반 창으로 여세요.')
}

export function checkInstalled(): Finding {
  const installed = window.matchMedia('(display-mode: standalone)').matches || 'standalone' in navigator && navigator.standalone === true
  return installed ? { name: '홈 화면', result: '정상', found: '설치한 아이콘에서 열림' }
    : { name: '홈 화면', result: '참고', found: '브라우저에서 열림', next: '홈 화면에 추가한 뒤 그 아이콘으로 열어 한 번 더 점검하세요.' }
}
