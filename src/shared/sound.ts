/**
 * Settings → Sound, pure: the equaliser presets as filters, when the night is, how far the sleep
 * timer's fade has gone, and the mood light's level from a visualizer frame. main/sound.ts applies
 * them through the audio engine (CLAUDE.md §21).
 */

import type { AudioFilter } from './audio'

export const EQ_PRESETS = [
  'off',
  'bass',
  'vocal',
  'treble',
  'night',
  'lofi',
  'acoustic',
  'electronic'
] as const
export type EqPreset = (typeof EQ_PRESETS)[number]

const shelf = (
  type: 'lowshelf' | 'highshelf',
  frequency: number,
  gain: number
): AudioFilter => ({
  type,
  frequency,
  gain,
  q: 0.7
})
const peak = (frequency: number, gain: number, q = 1): AudioFilter => ({
  type: 'peaking',
  frequency,
  gain,
  q
})

/** Gentle curves: no preset moves any band by more than 6 dB. */
export function eqPresetFilters(preset: string): AudioFilter[] {
  switch (preset) {
    case 'bass':
      return [shelf('lowshelf', 110, 6), peak(60, 2, 0.8), peak(350, -1.5, 1.2)]
    case 'vocal':
      return [shelf('lowshelf', 120, -2), peak(1500, 3, 0.9), peak(3200, 2.5, 1.1)]
    case 'treble':
      return [shelf('highshelf', 5000, 5), peak(2500, 1.5, 1)]
    case 'night':
      return [shelf('lowshelf', 120, -4), shelf('highshelf', 6500, -5), peak(1200, 1, 0.8)]
    case 'lofi':
      return [shelf('lowshelf', 90, -6), shelf('highshelf', 4800, -6), peak(900, 2, 0.7)]
    case 'acoustic':
      return [shelf('lowshelf', 140, 2), peak(2200, 2, 1), shelf('highshelf', 8000, 2.5)]
    case 'electronic':
      return [shelf('lowshelf', 90, 5), peak(800, -2, 1), shelf('highshelf', 7000, 4)]
    default:
      return []
  }
}

/** Whether `hour` falls in the night from `from` to `until` (which can wrap past midnight). */
export function isNight(hour: number, from: number, until: number): boolean {
  if (from === until) return false
  return from < until ? hour >= from && hour < until : hour >= from || hour < until
}

/** The engine's volume for the sleep timer's last minute: 1 down to 0, eased. */
export function sleepFadeLevel(msLeft: number, fadeMs = 60_000): number {
  if (msLeft >= fadeMs) return 1
  if (msLeft <= 0) return 0
  const t = msLeft / fadeMs
  return Math.round(t * t * 1000) / 1000
}

/**
 * The mood light's level from one frame's bands, 0 to 1: the low end weighed most, so it pulses
 * with the beat rather than following the cymbals.
 */
export function moodLevel(bands: readonly number[]): number {
  if (bands.length === 0) return 0
  const lowEnd = Math.max(1, Math.floor(bands.length / 6))
  let low = 0
  for (let i = 0; i < lowEnd; i++) low += bands[i] ?? 0
  let all = 0
  for (const band of bands) all += band
  const level = 0.65 * (low / lowEnd) + 0.35 * (all / bands.length)
  return Math.round(Math.min(1, Math.max(0, level)) * 100) / 100
}

/** Per-output presets: `{ sinkName: preset }`, from a stored record. */
export function readOutputPresets(raw: unknown): Record<string, EqPreset> {
  const out: Record<string, EqPreset> = {}
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out
  for (const [sink, preset] of Object.entries(raw)) {
    if (
      sink.length > 0 &&
      sink.length <= 200 &&
      (EQ_PRESETS as readonly string[]).includes(String(preset))
    )
      out[sink] = preset as EqPreset
  }
  return out
}
