import { readFile } from 'node:fs/promises';

/** 시험과 검사가 저장소의 지도 파일을 `fetch` 처럼 받는다. 없는 파일은 서버처럼 404로 답한다(압축본은 빌드가 만든다). */
export async function fileFetch(url) {
  try {
    return new Response(await readFile(new URL(url)));
  } catch (error) {
    if (error.code === 'ENOENT') return new Response(null, { status: 404 });
    throw error;
  }
}
