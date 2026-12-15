<script lang="ts">
  /*
   * What is heard, in the card-shaped pill (Settings → Pill → Visualizer). Main sends 32 levels
   * about 30 times a second, and only while this is on screen (`pillVisual`), so the drawing is
   * paced by them: one draw per message, none while the music is paused or silent.
   */
  let {
    bands,
    look,
    colour
  }: { bands: number[]; look: 'bars' | 'mirror' | 'wave'; colour: string } = $props()

  let canvas = $state<HTMLCanvasElement | null>(null)
  let box = $state({ width: 0, height: 0 })
  // Each bar falls back gently instead of snapping down, as the app's other visualizers do.
  let shown: number[] = []

  $effect(() => {
    if (!canvas) return
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return
      box = { width: entry.contentRect.width, height: entry.contentRect.height }
    })
    observer.observe(canvas)
    return () => observer.disconnect()
  })

  $effect(() => {
    const context = canvas?.getContext('2d')
    const { width, height } = box
    if (!canvas || !context || width < 4 || height < 4) return
    const scale = window.devicePixelRatio || 1
    const w = Math.round(width * scale)
    const h = Math.round(height * scale)
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    shown = bands.map((level, i) => Math.max(level, (shown[i] ?? 0) * 0.82))
    context.clearRect(0, 0, w, h)
    context.fillStyle = colour
    context.strokeStyle = colour
    const n = shown.length
    if (n === 0) return
    if (look === 'wave') {
      // A flowing line through the levels, over a faint body.
      context.lineWidth = 2 * scale
      context.lineJoin = 'round'
      context.beginPath()
      for (let i = 0; i < n; i += 1) {
        const x = (i / (n - 1)) * w
        const y = h - (shown[i] ?? 0) * (h - 2 * scale) - scale
        if (i === 0) context.moveTo(x, y)
        else {
          const px = ((i - 1) / (n - 1)) * w
          const py = h - (shown[i - 1] ?? 0) * (h - 2 * scale) - scale
          context.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2)
        }
      }
      context.stroke()
      context.lineTo(w, h)
      context.lineTo(0, h)
      context.closePath()
      context.globalAlpha = 0.18
      context.fill()
      context.globalAlpha = 1
      return
    }
    const gap = 2 * scale
    const bar = Math.max(1, (w - gap * (n - 1)) / n)
    for (let i = 0; i < n; i += 1) {
      const level = Math.max(0.04, shown[i] ?? 0)
      const x = i * (bar + gap)
      if (look === 'mirror') {
        const half = (level * h) / 2
        context.beginPath()
        context.roundRect(x, h / 2 - half, bar, half * 2, bar / 2)
        context.fill()
      } else {
        const tall = level * h
        context.beginPath()
        context.roundRect(x, h - tall, bar, tall, [bar / 2, bar / 2, 0, 0])
        context.fill()
      }
    }
  })
</script>

<canvas bind:this={canvas} class="visual" aria-hidden="true"></canvas>

<style>
  .visual {
    display: block;
    width: 100%;
    height: 100%;
    min-height: 0;
    opacity: 0.85;
  }
</style>
