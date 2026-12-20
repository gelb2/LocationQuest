import { fullGame } from '@/shared/service'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { AiApps, Chat } from '@/features/quest-mcp'
import { mcpConfig } from '@/features/quest-mcp/web.server'
import { engineOn } from '@/features/quest-mcp/server/chat-engine-list'

// 정본: [웹 안 채팅](../../../USER-LLM-CANON.md#웹-안-채팅)
export const metadata = { title: 'AI 채팅', robots: { index: false } }

export default async function ChatPage() {
  // Paused with the game (src/shared/service.ts). Read per request, so the build does not keep the answer it had.
  await connection()
  if (!fullGame()) notFound()
  // Per request: an engine is on only while its key is in the environment.
  const engine = engineOn(), mcp = mcpConfig()
  return <section className="sheet chat-page">
    <h1>AI 채팅</h1>
    {mcp && <AiApps address={mcp.resource} />}
    <Chat engine={engine?.name ?? null} />
  </section>
}
