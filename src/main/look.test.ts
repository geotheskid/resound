import { describe, expect, it } from 'vitest'
import { SETTINGS, coerce, defaults } from '@shared/settings-schema'
import type { SettingKey, Settings } from '@shared/settings-schema'
import { LOOK_PRESETS, PRESET_KEYS, isPresetOn, presetValues } from '@shared/look-presets'
import { frameCss, lookChromeCss, lookPageCss, motionMs, readLook } from '@shared/look'
import { capsuleColours, contrastOnVoid } from '@shared/capsule'

describe('Customize presets', () => {
  it('only write values their settings accept unchanged', () => {
    for (const preset of LOOK_PRESETS) {
      for (const [key, value] of Object.entries(presetValues(preset))) {
        expect(key in SETTINGS, `${preset.id}: ${key}`).toBe(true)
        expect(coerce(key as SettingKey, value), `${preset.id}: ${key}`).toEqual(value)
      }
    }
  })

  it('have unique ids and names, and the first is the defaults', () => {
    expect(new Set(LOOK_PRESETS.map((p) => p.id)).size).toBe(LOOK_PRESETS.length)
    expect(new Set(LOOK_PRESETS.map((p) => p.name)).size).toBe(LOOK_PRESETS.length)
    expect(isPresetOn(LOOK_PRESETS[0]!, defaults())).toBe(true)
  })

  it('are told apart: choosing one marks exactly that one', () => {
    for (const preset of LOOK_PRESETS) {
      const stored = { ...defaults(), ...presetValues(preset) } as Settings
      const on = LOOK_PRESETS.filter((p) => isPresetOn(p, stored)).map((p) => p.id)
      expect(on).toEqual([preset.id])
    }
  })

  it('reset every Customize setting and the accent', () => {
    expect(PRESET_KEYS).toContain('appearance.capsuleAccent')
    expect(PRESET_KEYS).toContain('look.curtain')
    expect(PRESET_KEYS).toContain('pill.skin')
    // The pill's shape is the listener's own: a look never resets it (0.13.0).
    expect(PRESET_KEYS).not.toContain('pill.size')
    expect(PRESET_KEYS).not.toContain('pill.width')
    expect(PRESET_KEYS).not.toContain('general.launchAs')
  })
})

describe('the look engine', () => {
  it('says nothing to the page at the defaults but the basics', () => {
    const css = lookPageCss(readLook(defaults()))
    expect(css).not.toContain('rs-aurora')
    expect(css).not.toContain('font-family')
  })

  it('draws each page background', () => {
    const look = (bg: string) =>
      lookPageCss(readLook({ ...defaults(), 'look.pageBackground': bg as never }))
    expect(look('aurora')).toContain('@keyframes rs-aurora')
    expect(look('artwork')).toContain('var(--bsc-cover, none)')
    expect(look('tint')).toContain('gradient')
  })

  it('turns every animation off when motion is off', () => {
    const css = lookPageCss(readLook({ ...defaults(), 'look.motion': 'off' }))
    expect(css).toMatch(/animation: none !important/)
    expect(motionMs(400, { motion: 'off', speed: 100 })).toBe(0)
  })

  it('scales durations by the speed', () => {
    expect(motionMs(400, { motion: 'full', speed: 200 })).toBe(200)
    expect(motionMs(400, { motion: 'full', speed: 50 })).toBe(800)
  })

  it('clamps numbers a hand-edited file could break', () => {
    const look = readLook({ ...defaults(), 'look.frameGap': 999, 'look.pageRadius': -4 })
    expect(look.frameGap).toBe(24)
    expect(look.pageRadius).toBe(0)
  })

  it('sets a font stack only when one is chosen', () => {
    expect(lookChromeCss(readLook(defaults()))).not.toContain('--bsc-font')
    expect(lookChromeCss(readLook({ ...defaults(), 'look.font': 'mono' }))).toContain(
      '--bsc-font'
    )
  })

  it('refuses a colour that is not three numbers in the frame sheet', () => {
    expect(frameCss({ frameColour: 'glow' }, '1 2 3')).toContain('rgb(1 2 3')
    expect(frameCss({ frameColour: 'glow' }, '1 2 3; } body { x')).not.toContain('body {')
  })
})

describe('Match the artwork', () => {
  it('lifts a dark cover until it reads on the void', () => {
    for (const cover of ['#101010', '#200010', '#003020', '#ff0000', '#ffffff']) {
      const { accent } = capsuleColours({
        ...capsuleBase(),
        accent: 'artwork',
        artworkColour: cover
      })
      expect(contrastOnVoid(accent), cover).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('falls back to a preset colour with no cover', () => {
    const { accent } = capsuleColours({ ...capsuleBase(), accent: 'artwork' })
    expect(accent).toMatch(/^#[0-9a-f]{6}$/i)
  })
})

function capsuleBase(): { accent: string; customAccent: string } {
  return { accent: 'emilia', customAccent: '' }
}
