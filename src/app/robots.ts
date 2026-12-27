// 정본: [검색과 공유 미리보기](../../WEB-ARCHITECTURE-CANON.md#검색과-공유-미리보기)
import type { MetadataRoute } from 'next'
import { webOrigin } from '@/shared/server/web-session/origin'

/**
 * Crawlers read the first screen and the open courses. The ranking shows participants' names to anyone, so crawlers stay off it.
 * Record, mission, check and report screens show nothing personal without a session; they say noindex themselves, which a crawler has to read.
 */
export default function robots(): MetadataRoute.Robots {
  const origin = webOrigin()
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/api/', '/admin', '/mcp', '/ranking'] },
    ...(origin && { sitemap: [origin + '/sitemap.xml', origin + '/seoul-events/sitemap.xml'] }),
  }
}
