import type { NowPlaying } from '@shared/now-playing'
import { formatClock } from '@shared/showcase'

/*
 * The now-playing card: a 1200×630 picture to share (the size link previews use), drawn on a
 * canvas from what is playing. The cover is read through CORS (SoundCloud's image host allows
 * it); a cover that cannot be read is left out rather than tainting the canvas.
 */

const W = 1200
const H = 630

function loadCover(url: string): Promise<HTMLImageElement | null> {
  if (!/^https:\/\/i\d*\.sndcdn\.com\//.test(url)) return Promise.resolve(null)
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    // The largest SoundCloud serves for every cover.
    img.src = url.replace(/-t\d+x\d+\./, '-t500x500.')
  })
}

function fitText(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text
  let cut = text
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > max) cut = cut.slice(0, -1)
  return `${cut.trimEnd()}…`
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

export async function drawNowPlayingCard(
  np: NowPlaying,
  accent: string,
  font: string
): Promise<string> {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''
  const cover = await loadCover(np.artwork)

  // The cover, blurred huge behind everything, then darkened: Spotify's colour wash.
  ctx.fillStyle = '#07060b'
  ctx.fillRect(0, 0, W, H)
  if (cover) {
    ctx.save()
    ctx.filter = 'blur(60px) saturate(1.4)'
    ctx.globalAlpha = 0.75
    ctx.drawImage(cover, -150, -300, W + 300, W + 300)
    ctx.restore()
  }
  const wash = ctx.createLinearGradient(0, 0, W, H)
  wash.addColorStop(0, 'rgb(0 0 0 / 25%)')
  wash.addColorStop(1, 'rgb(0 0 0 / 78%)')
  ctx.fillStyle = wash
  ctx.fillRect(0, 0, W, H)
  const glow = ctx.createRadialGradient(240, 120, 0, 240, 120, 700)
  glow.addColorStop(0, `${accent}55`)
  glow.addColorStop(1, `${accent}00`)
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, W, H)

  // The cover itself, with a soft shadow.
  const size = 420
  const x = 90
  const y = (H - size) / 2
  ctx.save()
  ctx.shadowColor = 'rgb(0 0 0 / 60%)'
  ctx.shadowBlur = 50
  ctx.shadowOffsetY = 18
  roundRect(ctx, x, y, size, size, 28)
  ctx.fillStyle = '#16141d'
  ctx.fill()
  ctx.restore()
  if (cover) {
    ctx.save()
    roundRect(ctx, x, y, size, size, 28)
    ctx.clip()
    ctx.drawImage(cover, x, y, size, size)
    ctx.restore()
  }

  // The words.
  const left = x + size + 70
  const width = W - left - 80
  ctx.fillStyle = 'rgb(255 255 255 / 60%)'
  ctx.font = `600 24px ${font}`
  ctx.fillText(np.playing ? 'NOW PLAYING' : 'LISTENING TO', left, 200)
  ctx.fillStyle = '#ffffff'
  ctx.font = `800 56px ${font}`
  ctx.fillText(fitText(ctx, np.title, width), left, 272)
  ctx.fillStyle = 'rgb(255 255 255 / 75%)'
  ctx.font = `500 34px ${font}`
  ctx.fillText(fitText(ctx, np.artist, width), left, 324)

  // The progress, as on the pill.
  if (np.duration > 0) {
    const barY = 380
    const done = Math.min(1, np.elapsed / np.duration)
    roundRect(ctx, left, barY, width, 8, 4)
    ctx.fillStyle = 'rgb(255 255 255 / 18%)'
    ctx.fill()
    roundRect(ctx, left, barY, Math.max(8, width * done), 8, 4)
    ctx.fillStyle = accent
    ctx.fill()
    ctx.fillStyle = 'rgb(255 255 255 / 55%)'
    ctx.font = `500 22px ${font}`
    ctx.fillText(formatClock(np.elapsed), left, barY + 44)
    const total = formatClock(np.duration)
    ctx.fillText(total, left + width - ctx.measureText(total).width, barY + 44)
  }

  // The app's mark, bottom right.
  ctx.fillStyle = accent
  ctx.font = `800 26px ${font}`
  const mark = '#1 Skids ReSound'
  ctx.fillText(mark, W - 80 - ctx.measureText(mark).width, H - 60)

  try {
    return canvas.toDataURL('image/png')
  } catch {
    return ''
  }
}
