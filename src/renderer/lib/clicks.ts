/**
 * Customize → Click sounds: a soft tick for ReSound's own buttons. Its volume comes from the
 * chrome tokens (`--rs-click-volume`, 0 while off, from lookChromeCss), so a view needs no IPC
 * to know. Made with Web Audio on the spot: no sound file, nothing loaded.
 */

let context: AudioContext | null = null

function volume(): number {
  const raw = getComputedStyle(document.documentElement).getPropertyValue('--rs-click-volume')
  const n = Number.parseFloat(raw)
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0
}

export function clickSound(pitch = 1): void {
  const level = volume()
  if (level <= 0) return
  try {
    context ??= new AudioContext({ latencyHint: 'interactive' })
    const now = context.currentTime
    const tone = new OscillatorNode(context, { type: 'sine', frequency: 1850 * pitch })
    const body = new OscillatorNode(context, { type: 'triangle', frequency: 620 * pitch })
    const gain = new GainNode(context, { gain: 0 })
    gain.gain.setValueAtTime(0, now)
    gain.gain.linearRampToValueAtTime(0.16 * level, now + 0.004)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.07)
    tone.connect(gain)
    body.connect(gain)
    gain.connect(context.destination)
    tone.start(now)
    body.start(now)
    tone.stop(now + 0.08)
    body.stop(now + 0.08)
  } catch {
    // No audio device: no tick, nothing else changes.
  }
}

/** Ticks for every button press in a view: call once from its main.ts or onMount. */
export function tickOnPress(): () => void {
  const listener = (event: PointerEvent): void => {
    const target =
      event.target instanceof Element
        ? event.target.closest('button, [role="button"], a')
        : null
    if (target) clickSound()
  }
  document.addEventListener('pointerdown', listener, { capture: true, passive: true })
  return () => document.removeEventListener('pointerdown', listener, { capture: true })
}
