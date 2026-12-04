'use client'

import { useEffect, useState } from 'react'
import { followPosition, type Reading } from './position'

/** Follows the position at once when it is already allowed, otherwise after `start`. */
export function usePosition() {
  const [following, setFollowing] = useState(false)
  const [reading, setReading] = useState<Reading | null>(null)
  useEffect(() => {
    navigator.permissions?.query({ name: 'geolocation' }).then(state => state.state === 'granted' && setFollowing(true), () => undefined)
  }, [])
  useEffect(() => following ? followPosition(setReading) : undefined, [following])
  return { following, reading, start: () => setFollowing(true) }
}
