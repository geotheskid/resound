/**
 * "Match my desktop" (Themes → Accent): the accent colour GTK 4 is themed with. noctalia writes it
 * from the wallpaper into `~/.config/gtk-4.0/noctalia.css`, imported by `gtk.css`; any other GTK
 * theme that defines the standard named colour works the same way. Pure, so it is tested.
 */

import { readHex } from './capsule'

/** `@define-color accent_bg_color #e467b2;` (or `accent_color`) → `#e467b2`, or null. */
export function readGtkAccent(css: string): string | null {
  for (const name of ['accent_bg_color', 'accent_color']) {
    const match = new RegExp(`@define-color\\s+${name}\\s+(#[0-9a-fA-F]{3,6})\\s*;`).exec(css)
    const hex = readHex(match?.[1])
    if (hex) return hex
  }
  return null
}
