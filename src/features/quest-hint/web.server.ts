import 'server-only'
export { finishGuide, readGuideResult, startGuide } from './server/guide-flow'

export function configuredGuideModel() {
  if (process.env.VERCEL || process.env.LOCATIONQUEST_OPENROUTER_GUIDE !== '1') return undefined
  const model = process.env.LOCATIONQUEST_OPENROUTER_MODEL?.trim()
  return model && /^[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._:-]*$/iu.test(model) ? model : undefined
}
