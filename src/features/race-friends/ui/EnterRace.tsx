'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { within } from '@/shared/ui/within'

/** Joins the race of the friend whose link was opened and takes the code out of the address, so sharing it again sends the reader's own. */
export function EnterRace({ runId, code }: { runId: string; code: string }) {
  const router = useRouter()
  useEffect(() => {
    void fetch('/api/runs/' + runId + '/race?with=' + code, { method: 'POST', signal: within(15) })
      .then(result => result.ok && router.replace('/runs/' + runId, { scroll: false }), () => undefined)
  }, [])
  return null
}
