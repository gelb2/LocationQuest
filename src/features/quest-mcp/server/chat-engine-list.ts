// 정본: [웹 안 채팅](../../../../USER-LLM-CANON.md#웹-안-채팅)
import 'server-only'

/**
 * The chat's engines by name, and whether each one's key is in the server's environment. Pages read only this; the engines themselves
 * (chat-engines.ts) bring their providers' SDKs and are loaded by the answer route alone.
 */
export const engineNames = [{ id: 'claude-api', name: 'Claude', on: () => !!process.env.ANTHROPIC_API_KEY?.trim() }] as const
export const engineOn = () => engineNames.find(engine => engine.on())
