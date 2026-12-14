import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { desktopColourFiles, type DesktopColours } from '@shared/desktop-colours'

/*
 * Customize → Share my colour with the desktop: the accent written to ~/.config/resound/ whenever
 * it changes (the artwork's colour included). Only rewritten when the text differs, so a program
 * watching the files is not woken for nothing.
 */

function folder(): string {
  const base = process.env.XDG_CONFIG_HOME || join(homedir(), '.config')
  return join(base, 'resound')
}

export function writeDesktopColours(colours: DesktopColours): void {
  try {
    mkdirSync(folder(), { recursive: true })
    for (const [name, text] of Object.entries(desktopColourFiles(colours))) {
      const path = join(folder(), name)
      let old = ''
      try {
        old = readFileSync(path, 'utf8')
      } catch {
        /* not written yet */
      }
      if (old !== text) writeFileSync(path, text)
    }
  } catch (error) {
    console.error('[colours] could not write the desktop colours:', error)
  }
}
