// 정본: [클라우드플레어 워커](../../../INFRASTRUCTURE-MIGRATION-CANON.md#클라우드플레어-워커)
// Where this build runs. next.config.mjs writes LQ_HOST into the build, so code for the other host is left out of the bundle when a
// branch reads `process.env.LQ_HOST` itself. Scripts and local servers run without it.

/** True in a worker. */
export const onCloudflare = process.env.LQ_HOST === 'cloudflare';

/** True on a public host, Vercel or Cloudflare: the loopback sign-in and files on disk stay closed there. */
export const hosted = () => onCloudflare || Boolean(process.env.VERCEL);

/**
 * The worker's bindings (wrangler.jsonc), as @opennextjs/cloudflare keeps them for the request being answered.
 * @returns {import('@cloudflare/workers-types').Cloudflare.Env & {
 *   ASSETS: import('@cloudflare/workers-types').Fetcher,
 *   MAPS: import('@cloudflare/workers-types').R2Bucket,
 *   PHOTOS: import('@cloudflare/workers-types').R2Bucket,
 *   IMAGES: import('@cloudflare/workers-types').ImagesBinding,
 * }}
 */
export function bindings() {
  const context = /** @type {any} */ (globalThis)[Symbol.for('__cloudflare-context__')];
  if (!context) throw new Error('Worker bindings are read while answering a request');
  return context.env;
}

/** The name of this deployment for records and page caches, or undefined on a local server. */
export const deploymentName = () => onCloudflare ? process.env.LQ_BUILD?.replace(/[^\w-]/gu, '')
  : process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) || process.env.VERCEL_DEPLOYMENT_ID?.slice(0, 64);
