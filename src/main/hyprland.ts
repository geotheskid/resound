import { execFile } from 'node:child_process'
import { createConnection, type Socket } from 'node:net'
import { join } from 'node:path'
import {
  isAddress,
  moveCommand,
  readClients,
  readMonitors,
  workspaceFromEvent,
  type HyprClient,
  type HyprMonitor
} from '@shared/hyprland'

/*
 * Talking to Hyprland (shared/hyprland.ts decides the positions): `hyprctl` for questions and
 * moves, the event socket for workspace changes. Everything here is a no-op off Hyprland, and
 * every failure is quiet: the pill still works, it just stays where Hyprland put it.
 */

export function onHyprland(): boolean {
  return process.platform === 'linux' && Boolean(process.env.HYPRLAND_INSTANCE_SIGNATURE)
}

function hyprctl(args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile('hyprctl', args, { timeout: 3000 }, (error, stdout) => {
      if (error) reject(new Error(`hyprctl: ${error.message}`))
      else resolve(stdout)
    })
  })
}

async function json(what: string): Promise<unknown> {
  try {
    return JSON.parse(await hyprctl([what, '-j'])) as unknown
  } catch {
    return null
  }
}

export async function findWindow(title: string): Promise<HyprClient | null> {
  if (!onHyprland()) return null
  return readClients(await json('clients')).find((c) => c.title === title) ?? null
}

export async function monitors(): Promise<HyprMonitor[]> {
  if (!onHyprland()) return []
  return readMonitors(await json('monitors'))
}

/** The monitor under the mouse pointer. */
export async function monitorUnderCursor(): Promise<HyprMonitor | null> {
  const [list, cursor] = await Promise.all([monitors(), json('cursorpos')])
  const x = typeof cursor === 'object' && cursor && 'x' in cursor ? Number(cursor.x) : NaN
  const y = typeof cursor === 'object' && cursor && 'y' in cursor ? Number(cursor.y) : NaN
  return (
    list.find((m) => x >= m.x && x < m.x + m.width && y >= m.y && y < m.y + m.height) ??
    list.find((m) => m.focused) ??
    null
  )
}

export async function moveWindow(address: string, x: number, y: number): Promise<void> {
  const command = moveCommand(address, x, y)
  if (!command || !isAddress(address)) return
  try {
    await hyprctl(['dispatch', command])
  } catch {
    // An old Hyprland with the hyprlang config: try its dispatcher instead.
    try {
      await hyprctl([
        'dispatch',
        'movewindowpixel',
        `exact ${Math.round(x)} ${Math.round(y)},address:${address}`
      ])
    } catch {
      /* the pill stays where it is */
    }
  }
}

/** The active workspace's name, then every change, until the returned function is called. */
export function watchWorkspaces(listener: (workspace: string) => void): () => void {
  if (!onHyprland()) return () => {}
  let socket: Socket | null = null
  let stopped = false
  let buffer = ''
  void json('activeworkspace').then((ws) => {
    if (!stopped && ws && typeof ws === 'object' && 'name' in ws && typeof ws.name === 'string')
      listener(ws.name)
  })
  const connect = (): void => {
    const runtime = process.env.XDG_RUNTIME_DIR ?? `/run/user/${process.getuid?.() ?? 1000}`
    const path = join(
      runtime,
      'hypr',
      process.env.HYPRLAND_INSTANCE_SIGNATURE ?? '',
      '.socket2.sock'
    )
    socket = createConnection(path)
    socket.setEncoding('utf8')
    socket.on('data', (chunk: string) => {
      buffer += chunk
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''
      for (const line of lines) {
        const ws = workspaceFromEvent(line)
        if (ws !== null) listener(ws)
      }
    })
    socket.on('error', () => {})
    socket.on('close', () => {
      // Hyprland restarting: try again in a while, never in a tight loop.
      if (!stopped) setTimeout(connect, 10_000)
    })
  }
  connect()
  return () => {
    stopped = true
    socket?.destroy()
  }
}
