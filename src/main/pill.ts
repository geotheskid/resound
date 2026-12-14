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
/** The capsule plus a margin for its glow. */
export const PILL_WIDTH = 472
export const PILL_HEIGHT = 108

let win: BaseWindow | null = null
let view: WebContentsView | null = null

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
  if (win && !win.isDestroyed()) {
    if (!win.isVisible()) win.showInactive()
    view?.webContents.send(CH.pillShown)
    return
  }

  win = new BaseWindow({
    title: PILL_TITLE,
    width: PILL_WIDTH,
    height: PILL_HEIGHT,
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
  next.setBounds({ x: 0, y: 0, width: PILL_WIDTH, height: PILL_HEIGHT })
  win.contentView.addChildView(next)
  view = next

  const shown = win
  next.webContents.once('did-finish-load', () => {
    if (shown.isDestroyed()) return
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
  if (win && !win.isDestroyed()) win.hide()
}

export function destroyPill(): void {
  if (win && !win.isDestroyed()) win.destroy()
  win = null
  view = null
}
