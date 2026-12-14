/**
 * Hyprland's side of the pill (main/hyprland.ts), pure. On Wayland an app cannot place its own
 * windows, so where the pill sits — snapping to an edge, its remembered spot, the screen it is
 * on, hiding on some workspaces — goes through Hyprland's own commands. Everything that
 * decides a position is here and tested.
 */

export type Rect = { x: number; y: number; width: number; height: number }

export type HyprClient = {
  address: string
  title: string
  at: [number, number]
  size: [number, number]
  monitor: number
  workspace: string
}

export type HyprMonitor = {
  id: number
  name: string
  x: number
  y: number
  width: number
  height: number
  /** The bars' room on each edge: left, top, right, bottom. */
  reserved: [number, number, number, number]
  focused: boolean
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
const pair = (v: unknown): [number, number] =>
  Array.isArray(v) ? [num(v[0]), num(v[1])] : [0, 0]

/** `hyprctl clients -j`, shaped. */
export function readClients(raw: unknown): HyprClient[] {
  if (!Array.isArray(raw)) return []
  return raw.filter(isRecord).map((c) => ({
    address: typeof c.address === 'string' ? c.address : '',
    title: typeof c.title === 'string' ? c.title : '',
    at: pair(c.at),
    size: pair(c.size),
    monitor: num(c.monitor),
    workspace:
      isRecord(c.workspace) && typeof c.workspace.name === 'string' ? c.workspace.name : ''
  }))
}

/** `hyprctl monitors -j`, shaped. Scaled monitors report their size in logical pixels here. */
export function readMonitors(raw: unknown): HyprMonitor[] {
  if (!Array.isArray(raw)) return []
  return raw.filter(isRecord).map((m) => {
    const scale = num(m.scale) || 1
    const transform = num(m.transform)
    const rotated = transform % 2 === 1
    const width = Math.round(num(rotated ? m.height : m.width) / scale)
    const height = Math.round(num(rotated ? m.width : m.height) / scale)
    const r = Array.isArray(m.reserved) ? m.reserved.map(num) : [0, 0, 0, 0]
    return {
      id: num(m.id),
      name: typeof m.name === 'string' ? m.name : '',
      x: num(m.x),
      y: num(m.y),
      width,
      height,
      reserved: [r[0] ?? 0, r[1] ?? 0, r[2] ?? 0, r[3] ?? 0],
      focused: m.focused === true
    }
  })
}

/** A window address Hyprland gave: the only thing put into a command, so it is checked. */
export function isAddress(v: unknown): v is string {
  return typeof v === 'string' && /^0x[0-9a-f]{1,16}$/.test(v)
}

/** The Lua that moves a window to a spot (Hyprland 0.57's Lua config dispatchers). */
export function moveCommand(address: string, x: number, y: number): string | null {
  if (!isAddress(address) || !Number.isFinite(x) || !Number.isFinite(y)) return null
  return `hl.dsp.window.move({ x = ${Math.round(x)}, y = ${Math.round(y)}, window = "address:${address}" })`
}

/** The room a floating pill may use on a monitor: inside its bars, with a margin. */
export function usableArea(monitor: HyprMonitor, margin = 12): Rect {
  const [left, top, right, bottom] = monitor.reserved
  return {
    x: monitor.x + left + margin,
    y: monitor.y + top + margin,
    width: monitor.width - left - right - 2 * margin,
    height: monitor.height - top - bottom - 2 * margin
  }
}

/**
 * Where a window let go at `rect` snaps to: the nearest edge (or corner, where both are near)
 * within `reach` pixels of the usable area, or null when it is nowhere near one.
 */
export function snapPosition(
  rect: Rect,
  area: Rect,
  reach = 64
): { x: number; y: number } | null {
  const left = rect.x - area.x
  const right = area.x + area.width - (rect.x + rect.width)
  const top = rect.y - area.y
  const bottom = area.y + area.height - (rect.y + rect.height)
  let x = rect.x
  let y = rect.y
  let snapped = false
  if (Math.abs(left) <= reach && Math.abs(left) <= Math.abs(right)) {
    x = area.x
    snapped = true
  } else if (Math.abs(right) <= reach) {
    x = area.x + area.width - rect.width
    snapped = true
  } else if (Math.abs(rect.x + rect.width / 2 - (area.x + area.width / 2)) <= reach / 2) {
    // The middle of the screen is a snap point too: that is where the pill starts.
    x = area.x + (area.width - rect.width) / 2
    snapped = true
  }
  if (Math.abs(top) <= reach && Math.abs(top) <= Math.abs(bottom)) {
    y = area.y
    snapped = true
  } else if (Math.abs(bottom) <= reach) {
    y = area.y + area.height - rect.height
    snapped = true
  }
  return snapped ? { x: Math.round(x), y: Math.round(y) } : null
}

/** Keep a window inside the area (a remembered spot on a screen that has since shrunk). */
export function clampInto(rect: Rect, area: Rect): { x: number; y: number } {
  return {
    x: Math.round(Math.min(Math.max(rect.x, area.x), area.x + area.width - rect.width)),
    y: Math.round(Math.min(Math.max(rect.y, area.y), area.y + area.height - rect.height))
  }
}

/**
 * Where a window of a new size goes so its bottom centre stays put: the pill grows upward and
 * outward from where it sits, as a dot opening or its card coming up.
 */
export function anchorBottomCentre(old: Rect, width: number, height: number): Rect {
  return {
    x: Math.round(old.x + (old.width - width) / 2),
    y: old.y + old.height - height,
    width,
    height
  }
}

/** "5, 6, music" → ['5', '6', 'music']. */
export function parseWorkspaces(text: unknown): string[] {
  if (typeof text !== 'string') return []
  return text
    .split(',')
    .map((s) => s.trim())
    .filter((s) => /^[\w-]{1,30}$/.test(s))
}

/** A line from Hyprland's event socket: `workspace>>5` → the workspace's name. */
export function workspaceFromEvent(line: string): string | null {
  const match = /^workspace>>(.+)$/.exec(line.trim())
  return match ? match[1]! : null
}
