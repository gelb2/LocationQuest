'use client'

import { useEffect } from 'react'
import { watchFailures } from './report-failure'

export function FailureReports() {
  useEffect(watchFailures, [])
  return null
}
