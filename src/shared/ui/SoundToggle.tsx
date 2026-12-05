'use client'

import { useEffect, useState } from 'react'
import { Icon } from './Icon'
import { cue, listen, setSound, soundOn } from './sound'

/** One press turns every sound of the game off or on, and the phone remembers it. */
export function SoundToggle() {
  const [on, setOn] = useState(true)
  useEffect(() => {
    setOn(soundOn())
    return listen()
  }, [])
  return <button type="button" className="sound" aria-label="소리" aria-pressed={on} onClick={() => {
    setSound(!on)
    setOn(!on)
    if (!on) cue('tap')
  }}><Icon name={on ? 'sound' : 'mute'} /></button>
}
