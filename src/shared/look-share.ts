/**
 * Customize looks as text: saved to a file, copied, loaded or pasted (Settings → Customize). A
 * look is the values of the settings a one-click look sets (`PRESET_KEYS`), as JSON with a
 * marker, so any text that is not one of ours is refused rather than half-applied.
 */

import { PRESET_KEYS } from './look-presets'
import { coerce, type SettingKey, type Settings } from './settings-schema'

const MARK = 'resound-look'

export function exportLook(values: Settings): string {
  const look: Record<string, unknown> = {}
  for (const key of PRESET_KEYS) look[key] = values[key]
  return JSON.stringify({ [MARK]: 1, look }, null, 2)
}

/**
 * The settings in a shared look, each checked by its own setting's rules. Null for anything that
 * is not a ReSound look. Settings outside a look's keys are ignored.
 */
export function importLook(text: string): Partial<Record<SettingKey, unknown>> | null {
  let raw: unknown
  try {
    raw = JSON.parse(text.slice(0, 200_000))
  } catch {
    return null
  }
  if (typeof raw !== 'object' || raw === null || !(MARK in raw)) return null
  const look = (raw as { look?: unknown }).look
  if (typeof look !== 'object' || look === null) return null
  const out: Partial<Record<SettingKey, unknown>> = {}
  for (const key of PRESET_KEYS) {
    if (key in look) out[key] = coerce(key, (look as Record<string, unknown>)[key])
  }
  return Object.keys(out).length > 0 ? out : null
}
