import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { app } from 'electron'
import { autostartEntry } from '@shared/autostart'

/*
 * General → Start when you log in. Linux: an XDG autostart entry (Hyprland with systemd's
 * xdg-desktop-autostart.target runs it, as GNOME and KDE do); elsewhere Electron's own login item.
 * A copy run from source never adds one: it would start a development build at every login.
 */

function entryPath(): string {
  const base = process.env.XDG_CONFIG_HOME || join(homedir(), '.config')
  return join(base, 'autostart', 'resound.desktop')
}

/** The program a login should start: the AppImage itself, never its temporary mount. */
function executable(): string | null {
  if (!app.isPackaged) return null
  return process.env.APPIMAGE || process.execPath
}

export function setStartAtLogin(on: boolean): void {
  if (process.platform !== 'linux') {
    if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: on, args: ['--autostart'] })
    return
  }
  const path = entryPath()
  try {
    const program = executable()
    if (!on || !program) {
      if (existsSync(path)) rmSync(path)
      return
    }
    const text = autostartEntry(program)
    if (existsSync(path) && readFileSync(path, 'utf8') === text) return
    mkdirSync(join(path, '..'), { recursive: true })
    writeFileSync(path, text)
  } catch (error) {
    console.error('[autostart] could not change the login entry:', error)
  }
}
