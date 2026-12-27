// 정본: [지도 코스 조절](../../OPERATOR-SECURITY-CANON.md#지도-코스-조절)
/** 운영 화면에서 저장한 파일의 내용. `most`(밀리초) 안에 받지 못했거나 `signal`이 끊었거나 모양이 틀리면 없다. 부르는 쪽은 기본값으로 돈다. */
export async function publishedContent(address, { fetcher = fetch, most = 3000, signal = AbortSignal.timeout(most) } = {}) {
  try {
    const response = await fetcher(address, { signal })
    const file = response.ok ? await response.json() : undefined
    return file?.content && typeof file.content === 'object' ? file.content : undefined
  } catch { return undefined }
}
