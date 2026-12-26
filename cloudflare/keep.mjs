// 정본: [지도 조각 전달](../INFRASTRUCTURE-MIGRATION-CANON.md#지도-조각-전달)
// 브라우저가 지도와 게임 파일을 얼마나 두고 쓰는지. 이름에 내용의 해시가 든 파일은 바뀌면 이름도 바뀌므로 다시 받지 않는다.
// 나머지는 두고 쓰되 열 때마다 바뀌었는지 묻는다. 그대로면 서버는 본문 없이 304로 답한다.
export const forGood = 'public, max-age=31536000, immutable'
export const askFirst = 'public, no-cache'

/** 지도 도구가 붙인 해시 열두 자리. */
const stamped = /[-/][0-9a-f]{12}\.[a-z0-9.]+$/u
export const mapFileKeeping = path => stamped.test(path) ? forGood : askFirst

/** R2에도 두는 도시의 파일 가운데 워커의 정적 파일로 싣는 것. 조각과 건물의 낱개 파일만 빼고 모두 싣는다. 뺀 파일은 조각마다 묶음(flight/, starts/, wide/, rest/)에 들어 있다. 정적 파일 요청은 워커 요청으로 세지 않는다. */
export const besideWorker = path => !/^(?:tiles\/-?\d+_-?\d+\/|buildings\/(?:tiles|meshes|models)\/)/u.test(path)

/** 워커를 거치지 않는 정적 파일의 규칙. 뒤의 것이 앞의 것을 바꾼다. */
export const staticKeeping = [
  ['/game-map/*', askFirst],
  ['/game-map/assets/*', forGood],
  ['/game-map/assets/facades/*', askFirst],
  ['/game-map/assets/surfaces/*', askFirst],
  ['/game-map/assets/footbridge.glb', askFirst],
  ['/game-map/data/*', forGood],
  ['/game-map/data/:region/manifest.json', askFirst],
  ['/game-map/tiles/*', forGood],
  ['/game-map/tiles/:list', askFirst],
  ['/game-map/cities/:city/flight/*', forGood],
  ['/game-map/cities/:city/starts/*', forGood],
  ['/game-map/cities/:city/wide/*', forGood],
  ['/game-map/cities/:city/rest/*', forGood],
  ['/game-map/cities/:city/lists/*', forGood],
  ['/game-mode/*', askFirst],
  ['/game-mode/assets/*', forGood],
  ['/game-mode/audio/ost/*', forGood],
  ['/icon*', askFirst],
]

const matcher = rule => new RegExp('^' + rule.replace(/[.]/gu, '\\.').replace(/:\w+/gu, '[^/]+').replace(/\*/gu, '.*') + '$', 'u')
const matchers = staticKeeping.map(([rule, value]) => [matcher(rule), value])
/** `path` 에 실제로 붙는 값. */
export const staticFileKeeping = path => matchers.reduce((value, [rule, next]) => rule.test(path) ? next : value, undefined)

/** Vite가 붙인 해시 여덟 자리 또는 지도 도구의 해시. */
const named = path => stamped.test(path) || /-[\w-]{8}\.[a-z0-9]+$/u.test(path)
/** 이름이 그대로인데 다시 묻지 않는 파일. 있으면 고친 파일을 기기가 받지 못한다. */
export const stuckFiles = paths => paths.filter(path => staticFileKeeping(path) === forGood && !named(path))
