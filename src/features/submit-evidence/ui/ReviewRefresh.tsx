'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

/** The photo check finishes a few seconds after the receipt, so the result is read twice and then left alone. */
export function ReviewRefresh() {
  const router = useRouter()
  useEffect(() => {
    const timers = [4_000, 12_000].map(delay => setTimeout(() => router.refresh(), delay))
    return () => timers.forEach(clearTimeout)
  }, [router])
  return null
}
