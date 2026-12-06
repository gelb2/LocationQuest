// 정본: [운영 DB 마이그레이션](../INFRASTRUCTURE-MIGRATION-CANON.md#운영-db-마이그레이션)
// The database owner's direct connection for the operator commands, run on the coordinator's Mac.
// `vercel env run -e production -- node scripts/<command>` passes the production variables and VERCEL=1: the Neon integration keeps
// the owner's direct address in LQ_NEON_DATABASE_URL_UNPOOLED, and DATABASE_URL there is the web role's pooled address. Under those
// variables only the owner's counts; without it the commands refuse rather than run as the web role.
// A local or disposable database comes in DATABASE_URL.
const vercelVariables = () => Boolean(process.env.VERCEL);

export function ownerConnection() {
  return process.env.LQ_NEON_DATABASE_URL_UNPOOLED || (vercelVariables() ? '' : process.env.DATABASE_URL) || '';
}

/** The variable the connection came from, to print in place of the address. */
export const ownerSource = () => process.env.LQ_NEON_DATABASE_URL_UNPOOLED ? 'LQ_NEON_DATABASE_URL_UNPOOLED' : 'DATABASE_URL';

/** Why a command under `vercel env run` has no connection, or '' when it is not under Vercel's variables. */
export const missingOwner = () => vercelVariables() && !process.env.LQ_NEON_DATABASE_URL_UNPOOLED
  ? 'Vercel 변수에 DB 소유자의 직접 연결(LQ_NEON_DATABASE_URL_UNPOOLED)이 없습니다. 웹 역할 연결(DATABASE_URL)로는 실행하지 않습니다.' : '';

// `vercel env run` sets VERCEL=1 on the Mac as well. Vercel's builds and functions run on Linux, where these commands never run.
export const onVercel = Boolean(process.env.VERCEL) && process.platform !== 'darwin';
