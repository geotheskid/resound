import { execFile } from 'node:child_process'

/*
 * General → Quiet during Do Not Disturb: noctalia's own answer, asked at most every 5 s and only
 * when a notification is about to go out. Anywhere else (no noctalia) it is never on.
 */

let cached: { at: number; on: boolean } | null = null

export function doNotDisturb(): Promise<boolean> {
  if (process.platform !== 'linux') return Promise.resolve(false)
  if (cached && Date.now() - cached.at < 5000) return Promise.resolve(cached.on)
  return new Promise((resolve) => {
    execFile(
      'noctalia',
      ['msg', 'notification-dnd-status'],
      { timeout: 2000 },
      (error, stdout) => {
        const on = !error && /^\s*(on|true|enabled|1)\s*$/i.test(stdout)
        cached = { at: Date.now(), on }
        resolve(on)
      }
    )
  })
}
