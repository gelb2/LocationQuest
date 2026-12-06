import { reportFailure } from '@/shared/ui/report-failure'

/** Reviewers see 1200 pixels, so a larger photo only takes longer to send. Without a size the browser opens the camera at 640 by 480. */
const longSide = 1280

export async function openBackCamera() {
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'environment', width: { ideal: longSide }, height: { ideal: 720 } } })
  } catch (error) {
    reportFailure(error instanceof DOMException && error.name === 'NotAllowedError' ? 'camera_denied' : 'camera_failed')
    throw error
  }
}

export function photoFrom(video: HTMLVideoElement) {
  const canvas = document.createElement('canvas')
  const ratio = Math.min(1, longSide / Math.max(video.videoWidth, video.videoHeight))
  canvas.width = Math.round(video.videoWidth * ratio)
  canvas.height = Math.round(video.videoHeight * ratio)
  canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height)
  return new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.88))
}

export function cameraProblem(error: unknown) {
  if (!navigator.onLine || error instanceof TypeError && navigator.mediaDevices || error instanceof DOMException && error.name === 'TimeoutError') return '인터넷 연결을 확인하고 다시 누르세요.'
  if (error instanceof DOMException && error.name === 'NotAllowedError') return '카메라 권한이 꺼져 있습니다. 브라우저 설정에서 카메라를 켜세요.'
  if (!navigator.mediaDevices) return '이 브라우저에서는 카메라를 열 수 없습니다. Safari나 Chrome에서 여세요.'
  // No camera at all (a computer without one, or none that matches) is told apart from a camera another app holds.
  if (error instanceof DOMException && ['NotFoundError', 'OverconstrainedError', 'DevicesNotFoundError'].includes(error.name)) return noCamera
  if (error instanceof DOMException && ['NotReadableError', 'TrackStartError'].includes(error.name)) return '카메라를 다른 앱이 쓰고 있습니다. 그 앱을 닫고 다시 누르세요.'
  return '카메라를 열 수 없습니다. 다시 누르세요.'
}

const noCamera = '이 기기에서 카메라를 찾지 못했습니다. 카메라가 있는 휴대폰에서 다시 여세요.'

/** The message for a camera that failed, after looking whether the device has any camera: none means no camera, whatever the error says. */
export async function cameraTrouble(error: unknown) {
  const devices = await navigator.mediaDevices?.enumerateDevices().catch(() => undefined)
  if (devices && !devices.some(device => device.kind === 'videoinput')) return noCamera
  return cameraProblem(error)
}
