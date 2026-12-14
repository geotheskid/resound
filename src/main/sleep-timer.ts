import { getNowPlaying, onNowPlayingChange } from './now-playing'
import { isDev } from './env'
import type { NowPlaying } from '@shared/now-playing'

/**
 * The sleep timer: pauses SoundCloud after a while, or when the current track ends.
 *
 * It never touches SoundCloud's page. Pausing goes through main/playback.ts, the one way to the
 * player from outside (CLAUDE.md §23), and only while something is playing, since that control
 * is a toggle: pressing it on a paused track would start it.
 */

export type SleepChoice = 'off' | '15' | '30' | '45' | '60' | '90' | '120' | 'track'

type Hooks = {
  /** Pause (a play/pause press; only called while playing). */
  pause: () => void
  /** The timer fired or was cancelled by itself: store the setting as Off. */
  done: () => void
}

let hooks: Hooks | null = null
let armed: SleepChoice = 'off'
let timer: ReturnType<typeof setTimeout> | null = null
let stopWatching: (() => void) | null = null
let firesAt: number | null = null

export function startSleepTimer(next: Hooks): void {
  hooks = next
}

/** When the timer will fire, in epoch ms, or null when it is off or follows the track. */
export function sleepTimerFiresAt(): number | null {
  return firesAt
}

function clear(): void {
  if (timer) clearTimeout(timer)
  timer = null
  stopWatching?.()
  stopWatching = null
  firesAt = null
}

function fire(): void {
  if (isDev) console.log(`[sleep] time is up (${armed})`)
  clear()
  armed = 'off'
  if (getNowPlaying()?.playing) hooks?.pause()
  hooks?.done()
}

/** Follow the setting. Re-arming the same choice is a no-op, so the countdown is not restarted. */
export function setSleepTimer(choice: string): void {
  const next = (
    ['off', '15', '30', '45', '60', '90', '120', 'track'].includes(choice) ? choice : 'off'
  ) as SleepChoice
  if (next === armed) return
  clear()
  armed = next
  if (next === 'off') return

  if (next === 'track') {
    const start = getNowPlaying()
    const url = start?.url ?? ''
    stopWatching = onNowPlayingChange((np: NowPlaying | null) => {
      if (!np) return
      // The track ended and the next began: pause it at once.
      if (url && np.url && np.url !== url) return fire()
      // Or, a second before the end of this one, so the next never starts.
      if (np.duration > 0 && np.elapsed >= np.duration - 1) fire()
    })
    if (isDev) console.log(`[sleep] at the end of ${url || 'the next track'}`)
    return
  }

  const ms = Number(next) * 60_000
  firesAt = Date.now() + ms
  timer = setTimeout(fire, ms)
  if (isDev) console.log(`[sleep] in ${next} minutes`)
}
