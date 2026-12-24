import { publicCourse } from '@/shared/server/map-course'

export const runtime = 'nodejs'

// The saved Seoul tour list of the explore mode, read once while the map loads. No sign-in and no database (src/proxy.ts leaves this path out of no-store).
export const GET = (request: Request) => publicCourse(request, 'tours')
