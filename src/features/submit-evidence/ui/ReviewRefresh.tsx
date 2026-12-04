'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

/** The photo check finishes a few seconds after the receipt, so the result is read a few times and then left alone. */
export function ReviewRefresh() {
  const router = useRouter()
  useEffect(() => {
    const timers = [2_000, 4_000, 8_000, 16_000].map(delay => setTimeout(() => router.refresh(), delay))
    return () => timers.forEach(clearTimeout)
  }, [router])
  return null
}
