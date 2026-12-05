/** The one-time enrollment code right after it was issued. Only its SHA-256 is stored, so it cannot be shown again. */
export function EnrollmentCode({ code }: { code: string }) {
  return <div role="status">
    <p>등록 코드<br /><strong className="recovery-code">{code}</strong></p>
    <p>본인에게 직접 전하세요. 24시간 안에 한 번 쓸 수 있고, 이 화면을 벗어나면 다시 볼 수 없습니다.</p>
  </div>
}
