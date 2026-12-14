import { nativeImage, type Session } from 'electron'
import { artworkColour } from '@shared/showcase'

/**
 * "Match the artwork": the colour that sums up the playing cover, for the accent, the pill and
 * the curtains (Settings → Themes → Accent, Customize → Pill player → Colour).
 *
 * The cover is fetched through SoundCloud's own session, so the request is the same image request
 * its page makes (usually answered from its cache), with the browser's own identity (CLAUDE.md
 * §10). Shrunk to 24px and read with the showcase's own `artworkColour`. One cover at a time: a
 * newer track's answer always wins.
 */

const SAFE_ARTWORK = /^https:\/\/i\d*\.sndcdn\.com\/[\w\-./]+$/

let current = ''
let colour: string | null = null
let asked = ''

export function artworkAccent(): string | null {
  return colour
}

/**
 * Work out the colour of `url`'s cover, then call `changed` if it differs. A url that is not an
 * https sndcdn image, or empty, clears it.
 */
export function noteArtwork(session: Session, url: string, changed: () => void): void {
  if (url === current) return
  current = url
  if (!SAFE_ARTWORK.test(url)) {
    if (colour !== null) {
      colour = null
      changed()
    }
    return
  }
  asked = url
  void readColour(session, url).then((next) => {
    // A newer track came along while this one loaded: its answer is the one that counts.
    if (asked !== url || next === null || next === colour) return
    colour = next
    changed()
  })
}

async function readColour(session: Session, url: string): Promise<string | null> {
  try {
    const response = await session.fetch(url)
    if (!response.ok) return null
    const image = nativeImage.createFromBuffer(Buffer.from(await response.arrayBuffer()))
    if (image.isEmpty()) return null
    const small = image.resize({ width: 24, height: 24, quality: 'good' })
    const bgra = small.toBitmap()
    // Chromium's bitmaps are BGRA; artworkColour reads RGBA.
    const rgba = new Uint8ClampedArray(bgra.length)
    for (let i = 0; i + 3 < bgra.length; i += 4) {
      rgba[i] = bgra[i + 2] ?? 0
      rgba[i + 1] = bgra[i + 1] ?? 0
      rgba[i + 2] = bgra[i] ?? 0
      rgba[i + 3] = bgra[i + 3] ?? 0
    }
    const rgb = artworkColour(rgba)
    if (!rgb) return null
    const hex = (n: number): string =>
      Math.max(0, Math.min(255, Math.round(n)))
        .toString(16)
        .padStart(2, '0')
    return `#${hex(rgb.r)}${hex(rgb.g)}${hex(rgb.b)}`
  } catch {
    return null
  }
}
