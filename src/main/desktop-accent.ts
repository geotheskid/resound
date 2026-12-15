import { readFileSync, watch, type FSWatcher } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { readGtkAccent } from '@shared/desktop-accent'

/*
 * "Match my desktop": the GTK 4 accent, read from the files noctalia (or any GTK theme) writes,
 * and watched, so a new wallpaper re-colours ReSound within a moment. Linux only; elsewhere, or
 * with no such file, there is no colour and the accent falls back to Emilia's.
 */

const FOLDER = join(homedir(), '.config', 'gtk-4.0')
const FILES = ['noctalia.css', 'gtk.css']

let colour: string | null = null
let watcher: FSWatcher | null = null
let settle: ReturnType<typeof setTimeout> | null = null

function read(): string | null {
  for (const file of FILES) {
    try {
      const hex = readGtkAccent(readFileSync(join(FOLDER, file), 'utf8'))
      if (hex) return hex
    } catch {
      // Not there: the next file, or no colour.
    }
  }
  return null
}

export function desktopAccent(): string | null {
  return colour
}

/** Read it now, and call `changed` whenever the colour itself changes. */
export function startDesktopAccent(changed: () => void): void {
  if (process.platform !== 'linux' || watcher) return
  colour = read()
  try {
    watcher = watch(FOLDER, () => {
      // noctalia rewrites several files in a burst: read once it has finished.
      if (settle) clearTimeout(settle)
      settle = setTimeout(() => {
        settle = null
        const next = read()
        if (next === colour) return
        colour = next
        changed()
      }, 400)
    })
    watcher.on('error', () => {
      watcher?.close()
      watcher = null
    })
  } catch {
    watcher = null
  }
}

export function stopDesktopAccent(): void {
  watcher?.close()
  watcher = null
  if (settle) clearTimeout(settle)
  settle = null
}
