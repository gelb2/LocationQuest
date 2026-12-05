'use client'

import { useEffect } from 'react'
import { type Cue, cueOnce } from './sound'

/** Sounds `cue` the first time this phone shows the state named by `id`. */
export function CueOnce({ id, cue }: { id: string; cue: Cue }) {
  useEffect(() => cueOnce(id, cue), [id, cue])
  return null
}
