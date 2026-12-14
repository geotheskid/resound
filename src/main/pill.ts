import { join } from 'node:path'
import { BaseWindow, WebContentsView } from 'electron'
import { hardenSession, routeNewWindowsToBrowser } from './session'
import { themeChromeView } from './chrome-theme'
import { isDev } from './env'
import { CH } from '@shared/ipc'
import type { Identity } from '@shared/identity'

/**
 * The pill player: a small capsule window that floats over every other app.
 *
 * Its own frameless, transparent window, so the capsule is all there is of it on screen. It plays
 * nothing itself: SoundCloud's page keeps playing in the main window, hidden or not, and the pill
 * only shows what is playing and presses the same media controls the tray does (main/playback.ts).
 * It is dragged by its body (`-webkit-app-region: drag`), which also works on Wayland, where an
 * app may not place its own windows; on Hyprland a window rule floats and pins it (see the README).
 */

/** The window's title. Hyprland's window rules match it, so it must not change. */
export const PILL_TITLE = 'ReSound Pill'
/** The capsule plus a margin for its glow, for each of Customize → Pill player → Size. */
export const PILL_SIZES = {
  compact: { width: 332, height: 96 },
  regular: { width: 472, height: 108 },
  large: { width: 592, height: 128 }
} as const
export type PillSize = keyof typeof PILL_SIZES
export const PILL_WIDTH = PILL_SIZES.regular.width
export const PILL_HEIGHT = PILL_SIZES.regular.height

let win: BaseWindow | null = null
let view: WebContentsView | null = null
let size: PillSize = 'regular'
/** Whether the pill should be on screen: shown, and not hidden from its menu or the tray. */
let wanted = false
/** "Hide when nothing is playing" has it out of sight for now. */
let idleHidden = false

/** Resize the pill (Customize → Pill player → Size), keeping its bottom centre where it is. */
export function setPillSize(next: PillSize): void {
  if (next === size) return
  size = next
  if (!win || win.isDestroyed()) return
  const { width, height } = PILL_SIZES[size]
  const old = win.getBounds()
  win.setBounds({
    x: Math.round(old.x + (old.width - width) / 2),
    y: old.y + old.height - height,
    width,
    height
  })
  view?.setBounds({ x: 0, y: 0, width, height })
}

/**
 * Out of sight while nothing plays ("Hide when nothing is playing"), back when music plays.
 * Never shows a pill that was not wanted on screen anyway.
 */
export function setPillIdleHidden(hidden: boolean): void {
  if (hidden === idleHidden) return
  idleHidden = hidden
  if (!win || win.isDestroyed() || !wanted) return
  if (hidden) win.hide()
  else {
    win.showInactive()
    view?.webContents.send(CH.pillShown)
  }
}

export function pillView(): WebContentsView | null {
  return view
}

/** The pill's own window, for its right-click menu. */
export function pillWindow(): BaseWindow | null {
  return win && !win.isDestroyed() ? win : null
}

export function pillVisible(): boolean {
  return win !== null && !win.isDestroyed() && win.isVisible()
}

/** Show the pill, making it first if needed; it plays its curtains open each time. */
export function showPill(identity: Identity, url: string): void {
  wanted = true
  if (win && !win.isDestroyed()) {
    if (idleHidden) return
    if (!win.isVisible()) win.showInactive()
    view?.webContents.send(CH.pillShown)
    return
  }
  const { width, height } = PILL_SIZES[size]

  win = new BaseWindow({
    title: PILL_TITLE,
    width,
    height,
    frame: false,
    transparent: true,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    hasShadow: false,
    show: false,
    backgroundColor: '#00000000'
  })
  win.setAlwaysOnTop(true, 'floating')
  win.setVisibleOnAllWorkspaces(true)

  const next = new WebContentsView({
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/chrome.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      devTools: isDev
    }
  })
  hardenSession(next.webContents.session, identity)
  routeNewWindowsToBrowser(next.webContents)
  next.setBackgroundColor('#00000000')
  themeChromeView(next, 'header')
  next.setBounds({ x: 0, y: 0, width, height })
  win.contentView.addChildView(next)
  view = next

  const shown = win
  next.webContents.once('did-finish-load', () => {
    if (shown.isDestroyed() || idleHidden) return
    shown.showInactive()
    next.webContents.send(CH.pillShown)
  })
  win.on('closed', () => {
    if (!next.webContents.isDestroyed()) next.webContents.close()
    if (win === shown) {
      win = null
      view = null
    }
  })
  void next.webContents.loadURL(url)
}

/** Hide the pill (its curtains have already closed). The tray, or a second launch, brings it back. */
export function hidePill(): void {
  wanted = false
  if (win && !win.isDestroyed()) win.hide()
}

export function destroyPill(): void {
  wanted = false
  if (win && !win.isDestroyed()) win.destroy()
  win = null
  view = null
}
