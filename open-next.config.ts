// 정본: [클라우드플레어 워커](INFRASTRUCTURE-MIGRATION-CANON.md#클라우드플레어-워커)
import { defineCloudflareConfig } from '@opennextjs/cloudflare'
import { incrementalCache, tagCache } from './cloudflare/cache.mjs'

export default {
  ...defineCloudflareConfig({ incrementalCache, tagCache }),
  buildCommand: 'npx next build',
}
