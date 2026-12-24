/**
 * 브라우저가 다시 물은 `If-None-Match` 가 지금 판과 같은지. 응답을 압축하는 서버는 ETag 앞에 `W/` 를 붙이고 브라우저는 그대로 돌려준다.
 * RFC 9110 13.1.2: `If-None-Match` 는 `W/` 를 떼고 비교하고, 여러 값을 쉼표로 적을 수 있다.
 * @param {string | null} asked
 * @param {string} tag
 */
export function sameTag(asked, tag) {
  const bare = (/** @type {string} */ value) => value.trim().replace(/^W\//u, '')
  return asked !== null && (asked.trim() === '*' || asked.split(',').some(each => bare(each) === bare(tag)))
}
