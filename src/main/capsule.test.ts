import { describe, expect, it } from 'vitest'
import {
  capsuleChromeCss,
  capsuleColours,
  capsuleCss,
  contrastOnVoid,
  isCapsuleTheme,
  readHex,
  CAPSULE_ACCENTS
} from '@shared/capsule'

const base = {
  accent: 'emilia',
  customAccent: '#b48cff',
  blur: 18,
  glass: 55,
  roundness: 65,
  glow: 50,
  ambient: true
}

describe('Capsule look', () => {
  it('reads only real hex colours', () => {
    expect(readHex('#ABC')).toBe('#aabbcc')
    expect(readHex(' #ff3b5c ')).toBe('#ff3b5c')
    expect(readHex('red; } body { display:none')).toBeNull()
    expect(readHex(undefined)).toBeNull()
  })

  it('falls back to Emilia for an unknown accent or a bad custom colour', () => {
    expect(capsuleColours({ accent: 'nope', customAccent: '' }).accent).toBe('#b48cff')
    expect(capsuleColours({ accent: 'custom', customAccent: 'url(x)' }).accent).toBe('#b48cff')
    expect(capsuleColours({ accent: 'custom', customAccent: '#123456' }).accent).toBe('#123456')
  })

  it('writes only variables, and clamps every number', () => {
    const css = capsuleCss({ ...base, blur: 999, glass: -5, roundness: Number.NaN, glow: 200 })
    expect(css).toMatch(/^html:root \{[^{}]*\}\n$/)
    expect(css).toContain('--rz-blur: 40px')
    expect(css).toContain('--rz-glass-alpha: 0.00')
    expect(css).toContain('--rz-pill: 0px')
    expect(css).toContain('--rz-glow: 1.00')
  })

  it('keeps every preset accent, and a lifted custom one, at 3:1 for the focus ring', () => {
    for (const [accent] of Object.values(CAPSULE_ACCENTS)) {
      expect(contrastOnVoid(accent), accent).toBeGreaterThanOrEqual(3)
    }
    const dark = capsuleChromeCss({ ...base, accent: 'custom', customAccent: '#200010' })
    const hex = /--bsc-accent: (#[0-9a-f]{6})/.exec(dark)?.[1] ?? ''
    expect(contrastOnVoid(hex)).toBeGreaterThanOrEqual(3)
  })

  it('knows its themes', () => {
    expect(isCapsuleTheme('rezero')).toBe(true)
    expect(isCapsuleTheme('rezero-rem')).toBe(true)
    expect(isCapsuleTheme('darkcloud')).toBe(false)
    expect(isCapsuleTheme(42)).toBe(false)
  })
})
