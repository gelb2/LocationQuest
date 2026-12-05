// 정본: [Vercel이 관리하는 Neon](../INFRASTRUCTURE-MIGRATION-CANON.md#vercel이-관리하는-neon)
// The Vercel Neon integration puts the database owner's addresses (LQ_NEON_*) into every production function's environment.
// The app connects as the web role (DATABASE_URL) and never as the owner, so the server drops them before it serves a request.
export function register() {
  for (const name of Object.keys(process.env)) if (name.startsWith('LQ_NEON_')) delete process.env[name]
}
