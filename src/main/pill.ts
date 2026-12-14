import { join } from 'node:path'
import { app, BaseWindow, WebContentsView } from 'electron'
import { hardenSession, routeNewWindowsToBrowser } from './session'
import { themeChromeView } from './chrome-theme'
import { isDev } from './env'
import { readRecord, writeJson } from './json-file'
import {
  findWindow,
  monitorUnderCursor,
  monitors,
  moveWindow,
  onHyprland,
  watchWorkspaces
} from './hyprland'
import { CH } from '@shared/ipc'
import {
  anchorBottomCentre,
  clampInto,
  parseWorkspaces,
  snapPosition,
  usableArea,
  type HyprMonitor
} from '@shared/hyprland'
import type { Identity } from '@shared/identity'

/**
 * The pill player: a small capsule window that floats over every other app.
 *
 * Its own frameless, transparent window, so the capsule is all there is of it on screen. It plays
 * nothing itself: SoundCloud's page keeps playing in the main window, hidden or not, and the pill
 * only shows what is playing and presses the same media controls the tray does (main/playback.ts).
 * It is dragged by its body (`-webkit-app-region: drag`), which also works on Wayland, where an
 * app may not place its own windows; on Hyprland a window rule floats and pins it, and
 * main/hyprland.ts moves it (snapping, its remembered spot, the screen it opens on).
 */

/** The window's title. Hyprland's window rules match it, so it must not change. */
export const PILL_TITLE = 'ReSound Pill'
/** The capsule plus a margin for its glow, for each of Customize → Pill player → Size. */
export const PILL_SIZES = {
  dot: { width: 76, height: 76 },
  compact: { width: 332, height: 96 },
  regular: { width: 472, height: 108 },
  large: { width: 592, height: 128 }
} as const
export type PillSize = keyof typeof PILL_SIZES
export const PILL_WIDTH = PILL_SIZES.regular.width
export const PILL_HEIGHT = PILL_SIZES.regular.height
/** The card over the pill while it is pointed at ("Card on hover"). */
export const PEEK_HEIGHT = 236
const PEEK_MIN_WIDTH = 420
/** The dock is drawn over the bottom of the screen without reserving room (noctalia). */
const DOCK_CLEARANCE = 136

export type PillPlacement = {
  snap: boolean
  remember: boolean
  screen: 'remember' | 'mouse'
  hideOnWorkspaces: string
  clickThrough: boolean
}

let win: BaseWindow | null = null
let view: WebContentsView | null = null
let size: PillSize = 'regular'
let hover = false
let peek = false
let placement: PillPlacement = {
  snap: true,
  remember: true,
  screen: 'remember',
  hideOnWorkspaces: '',
  clickThrough: false
}
/** Whether the pill should be on screen: shown, and not hidden from its menu or the tray. */
let wanted = false
/** "Hide when nothing is playing" has it out of sight for now. */
let idleHidden = false
/** It is on a workspace listed in "Hide on workspaces". */
let workspaceHidden = false
let stopWorkspaces: (() => void) | null = null
let dragWatch: ReturnType<typeof setTimeout> | null = null

function positionFile(): string {
  return join(app.getPath('userData'), 'pill-position.json')
}

/** The size the window should be now: its size, opened from a dot, with its card or not. */
function wantedSize(): { width: number; height: number } {
  const base = size === 'dot' && (hover || peek) ? PILL_SIZES.compact : PILL_SIZES[size]
  return peek
    ? { width: Math.max(base.width, PEEK_MIN_WIDTH), height: base.height + PEEK_HEIGHT }
    : base
}

/**
 * Give the window its wanted size, keeping the capsule's bottom centre where it is: grown, it
 * opens upward and outward. On Hyprland the move goes through Hyprland, since Wayland ignores
 * an app's own position.
 */
/** Resizes run one after another, so a hover and a peek in quick succession never cross. */
let sizing: Promise<void> = Promise.resolve()
function queueSize(): void {
  sizing = sizing.then(applySize, applySize)
}

async function applySize(): Promise<void> {
  const shown = win
  if (!shown || shown.isDestroyed()) return
  const { width, height } = wantedSize()
  const bounds = shown.getBounds()
  if (bounds.width === width && bounds.height === height) return
  // A resize moves the window too; that is not the user dragging it, so nothing is saved.
  if (dragWatch) clearTimeout(dragWatch)
  dragWatch = null
  if (onHyprland()) {
    const client = await findWindow(PILL_TITLE)
    if (shown.isDestroyed()) return
    shown.setBounds({ ...bounds, width, height })
    view?.setBounds({ x: 0, y: 0, width, height })
    if (client) {
      const old = {
        x: client.at[0],
        y: client.at[1],
        width: client.size[0],
        height: client.size[1]
      }
      const next = anchorBottomCentre(old, width, height)
      // Hyprland resizes a floating window about its centre, and only once the client has
      // drawn the new size: moving it before then was undone, and the pill crept up by half
      // the card's height each time the card opened (seen 2026-12-14). So wait for the size.
      for (let round = 0; round < 20; round += 1) {
        const now = await findWindow(PILL_TITLE)
        if (shown.isDestroyed()) return
        if (now && now.size[0] === width && now.size[1] === height) break
        await new Promise((resolve) => setTimeout(resolve, 30))
      }
      await moveWindow(client.address, next.x, next.y)
    }
    return
  }
  shown.setBounds(anchorBottomCentre(bounds, width, height))
  view?.setBounds({ x: 0, y: 0, width, height })
}

/** Resize the pill (Customize → Pill player → Size), keeping its bottom centre where it is. */
export function setPillSize(next: PillSize): void {
  if (next === size) return
  size = next
  queueSize()
}

/** The pill's renderer: the pointer is over it (a dot opens), and whether its card is up. */
export function setPillHover(state: { hover: boolean; peek: boolean }): void {
  if (state.hover === hover && state.peek === peek) return
  hover = state.hover
  peek = state.peek
  queueSize()
}

/** Customize → Pill placement, and "Clicks pass through". */
export function setPillPlacement(next: PillPlacement): void {
  const old = placement
  placement = next
  if (next.clickThrough !== old.clickThrough && win && !win.isDestroyed()) {
    win.setIgnoreMouseEvents(next.clickThrough)
    view?.webContents.send(CH.pillClickThrough, next.clickThrough)
  }
  if (next.hideOnWorkspaces !== old.hideOnWorkspaces || !stopWorkspaces) watchHiddenWorkspaces()
}

export function pillClickThrough(): boolean {
  return placement.clickThrough
}

function watchHiddenWorkspaces(): void {
  stopWorkspaces?.()
  stopWorkspaces = null
  const hiddenOn = parseWorkspaces(placement.hideOnWorkspaces)
  if (hiddenOn.length === 0) {
    workspaceHidden = false
    refreshVisibility()
    return
  }
  stopWorkspaces = watchWorkspaces((workspace) => {
    workspaceHidden = hiddenOn.includes(workspace)
    refreshVisibility()
  })
}

function hiddenNow(): boolean {
  return idleHidden || workspaceHidden
}

function refreshVisibility(): void {
  if (!win || win.isDestroyed() || !wanted) return
  if (hiddenNow()) {
    if (win.isVisible()) win.hide()
  } else if (!win.isVisible()) {
    win.showInactive()
    view?.webContents.send(CH.pillShown)
    void placeOnShow()
  }
}

/**
 * Out of sight while nothing plays ("Hide when nothing is playing"), back when music plays.
 * Never shows a pill that was not wanted on screen anyway.
 */
export function setPillIdleHidden(hidden: boolean): void {
  if (hidden === idleHidden) return
  idleHidden = hidden
  refreshVisibility()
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

/**
 * Where the pill goes as it appears (Hyprland only): the screen under the mouse, or its
 * remembered spot, kept on screen. Otherwise Hyprland's window rule places it.
 */
async function placeOnShow(): Promise<void> {
  if (!onHyprland()) return
  const client = await findWindow(PILL_TITLE)
  if (!client) return
  const rect = {
    x: client.at[0],
    y: client.at[1],
    width: client.size[0],
    height: client.size[1]
  }
  if (placement.screen === 'mouse') {
    const monitor = await monitorUnderCursor()
    if (!monitor) return
    const area = usableArea(monitor)
    await moveWindow(
      client.address,
      area.x + (area.width - rect.width) / 2,
      monitor.y + monitor.height - rect.height - DOCK_CLEARANCE
    )
    return
  }
  if (!placement.remember) return
  const saved = readRecord(positionFile())
  const centre = Number(saved.centre)
  const bottom = Number(saved.bottom)
  if (!Number.isFinite(centre) || !Number.isFinite(bottom)) return
  const x = Math.round(centre - rect.width / 2)
  const y = bottom - rect.height
  const list = await monitors()
  const monitor: HyprMonitor | undefined =
    list.find((m) => m.name === saved.monitor) ?? list.find((m) => m.focused) ?? list[0]
  if (!monitor) return
  const spot = clampInto({ ...rect, x, y }, usableArea(monitor, 0))
  if (spot.x !== rect.x || spot.y !== rect.y) await moveWindow(client.address, spot.x, spot.y)
}

/**
 * After the pill is grabbed (it takes focus as it is pressed), follow it for a while: once it
 * stops moving, snap it to a nearby edge and remember the spot. Hyprland tells no one about a
 * drag, so its position is asked a few times a second, and only for these few seconds.
 */
function watchDrag(): void {
  if (!onHyprland() || (!placement.snap && !placement.remember)) return
  if (dragWatch) clearTimeout(dragWatch)
  let last = ''
  let lastSize = ''
  let moved = false
  let still = 0
  let rounds = 0
  const step = async (): Promise<void> => {
    dragWatch = null
    rounds += 1
    const client = await findWindow(PILL_TITLE)
    if (!client || rounds > 80) return
    const here = `${client.at[0]},${client.at[1]}`
    const sized = `${client.size[0]}x${client.size[1]}`
    if (lastSize && sized !== lastSize) {
      // The card opened or a dot grew: the window moved by being resized, not dragged.
      moved = false
      still = 0
      last = ''
    }
    lastSize = sized
    if (last && here !== last) {
      moved = true
      still = 0
    } else if (last) still += 1
    last = here
    if (moved && still >= 2) {
      const list = await monitors()
      const monitor = list.find((m) => m.id === client.monitor) ?? list[0]
      if (!monitor) return
      const rect = {
        x: client.at[0],
        y: client.at[1],
        width: client.size[0],
        height: client.size[1]
      }
      let spot = { x: rect.x, y: rect.y }
      if (placement.snap) {
        const snapped = snapPosition(rect, usableArea(monitor))
        if (snapped) {
          spot = snapped
          await moveWindow(client.address, snapped.x, snapped.y)
        }
      }
      if (placement.remember) {
        // Saved as the bottom centre, which stays put whatever the pill's height: its top-left
        // moves as the card opens and a dot grows (2026-12-14).
        writeJson(positionFile(), {
          centre: Math.round(spot.x + rect.width / 2),
          bottom: spot.y + rect.height,
          monitor: monitor.name
        })
      }
      return
    }
    dragWatch = setTimeout(() => void step(), 250)
  }
  dragWatch = setTimeout(() => void step(), 250)
}

/** Show the pill, making it first if needed; it plays its curtains open each time. */
export function showPill(identity: Identity, url: string): void {
  wanted = true
  if (win && !win.isDestroyed()) {
    refreshVisibility()
    if (win.isVisible()) view?.webContents.send(CH.pillShown)
    return
  }
  const { width, height } = wantedSize()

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
  if (placement.clickThrough) win.setIgnoreMouseEvents(true)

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
  shown.on('focus', watchDrag)
  next.webContents.once('did-finish-load', () => {
    if (shown.isDestroyed() || hiddenNow()) return
    shown.showInactive()
    next.webContents.send(CH.pillShown)
    // Hyprland's rule has placed it by now; then our own placement, a moment later.
    setTimeout(() => void placeOnShow(), 150)
  })
  win.on('closed', () => {
    if (!next.webContents.isDestroyed()) next.webContents.close()
    if (win === shown) {
      win = null
      view = null
    }
  })
  void next.webContents.loadURL(url)
  if (!stopWorkspaces) watchHiddenWorkspaces()
}

/** Hide the pill (its curtains have already closed). The tray, or a second launch, brings it back. */
export function hidePill(): void {
  wanted = false
  if (win && !win.isDestroyed()) win.hide()
}

export function destroyPill(): void {
  wanted = false
  stopWorkspaces?.()
  stopWorkspaces = null
  if (dragWatch) clearTimeout(dragWatch)
  if (win && !win.isDestroyed()) win.destroy()
  win = null
  view = null
}
