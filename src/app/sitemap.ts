// 정본: [검색과 공유 미리보기](../../WEB-ARCHITECTURE-CANON.md#검색과-공유-미리보기)
import type { MetadataRoute } from 'next'
import { connection } from 'next/server'
import { byListing } from '@/entities/quest/course'
import { coursePath } from '@/entities/quest/course-facts'
import { openCourses } from '@/features/anonymous-account/web.server'
import { serviceProvider } from '@/shared/server/provider'
import { webOrigin } from '@/shared/server/web-session/origin'

/** The first screen, every course anyone can join, and the terms once they are published. Addresses need the site's own origin. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection()
  const origin = webOrigin()
  if (!origin) return []
  const courses = [...await openCourses(null)].sort(byListing)
  return [{ url: origin + '/' }, ...courses.map(course => ({ url: origin + coursePath(course.id) })),
    ...serviceProvider() ? [{ url: origin + '/privacy' }, { url: origin + '/location-terms' }] : []]
}
