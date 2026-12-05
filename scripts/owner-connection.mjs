// 정본: [운영 DB 마이그레이션](../INFRASTRUCTURE-MIGRATION-CANON.md#운영-db-마이그레이션)
// The database owner's direct connection for the operator commands, run on the coordinator's Mac.
// `vercel env run -e production -- node scripts/<command>` passes the production variables: the Neon integration keeps the owner's
// direct address in LQ_NEON_DATABASE_URL_UNPOOLED, and DATABASE_URL there is the web role's pooled address, so the owner's goes first.
// A local or disposable database comes in DATABASE_URL.
export function ownerConnection() {
  return process.env.LQ_NEON_DATABASE_URL_UNPOOLED || process.env.DATABASE_URL || '';
}

/** The variable the connection came from, to print in place of the address. */
export const ownerSource = () => process.env.LQ_NEON_DATABASE_URL_UNPOOLED ? 'LQ_NEON_DATABASE_URL_UNPOOLED' : 'DATABASE_URL';

// `vercel env run` sets VERCEL=1 on the Mac as well. Vercel's builds and functions run on Linux, where these commands never run.
export const onVercel = Boolean(process.env.VERCEL) && process.platform !== 'darwin';
