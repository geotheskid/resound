/**
 * One clock for a view's endless decorative loops (a breathing glow, a spinning cover, the little
 * playing bars, a scrolling title).
 *
 * Left alone, each running CSS animation makes Chromium draw a new frame on every screen refresh,
 * and on Wayland every frame passes through the GPU process and our main process too. On a
 * low-end laptop (AMD 3015e, 2 cores) one transform-only loop in the pill cost about 50% of the
 * CPU, and four together nearly 80% (measured 2026-12-14). Stepping each loop on its own would
 * not help: four loops stepping at different moments still fill every frame.
 *
 * So this pauses every infinite animation in the document and moves them all forward together,
 * `fps` times a second, from the document's own timeline: each keeps the phase, speed and easing
 * it was written with, and frames are drawn only on the clock's ticks. One-off animations
 * (entrances, ripples, the curtains) are left to run at full rate.
 */
export function startFrameClock(fps = 30): () => void {
  // Each loop's start on the document's timeline, kept as it is paused (pausing clears it).
  const starts = new WeakMap<Animation, number>()
  let timer: ReturnType<typeof setTimeout> | null = null
  let stopped = false

  const tick = (): void => {
    timer = null
    if (stopped) return
    // A hidden view draws nothing: wait for it to be shown (visibilitychange) or a loop to start.
    if (document.hidden) return
    const now = Number(document.timeline.currentTime ?? 0)
    let any = false
    for (const animation of document.getAnimations()) {
      if (animation.effect?.getTiming().iterations !== Infinity) continue
      let start = starts.get(animation)
      if (start === undefined) {
        if (animation.playState !== 'running' || animation.startTime === null) continue
        start = Number(animation.startTime)
        starts.set(animation, start)
        animation.pause()
      }
      animation.currentTime = (now - start) * animation.playbackRate
      any = true
    }
    // With no loop left, sleep until one starts.
    if (any) timer = setTimeout(tick, 1000 / fps)
  }
  const wake = (): void => {
    if (!timer && !stopped) timer = setTimeout(tick, 0)
  }

  document.addEventListener('animationstart', wake, true)
  document.addEventListener('visibilitychange', wake)
  wake()
  return () => {
    stopped = true
    if (timer) clearTimeout(timer)
    document.removeEventListener('animationstart', wake, true)
    document.removeEventListener('visibilitychange', wake)
  }
}
