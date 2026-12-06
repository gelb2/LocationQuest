// 정본: [AI 앱 수락·제출](../../../../USER-LLM-CANON.md#ai-앱-수락제출)

/** How a photo came in, for the reviewer: nothing for the game, the AI app's name for MCP, the web chat. */
export function photoOrigin(via: 'game' | 'mcp' | 'chat', app: string | null) {
  if (via === 'mcp') return `AI 앱 제출(${app ?? '앱 이름 없음'})`
  if (via === 'chat') return '웹 AI 채팅 제출'
  return null
}

/** A mission received without the participant's location, as an AI app receives one. */
export const withoutLocationLabel = '위치 미확인 수락'
