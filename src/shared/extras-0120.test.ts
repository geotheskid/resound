import { describe, expect, it } from 'vitest'
import { readGtkAccent } from './desktop-accent'
import { capsuleColours } from './capsule'
import { paletteCommands, readSetCommand, searchPalette } from './palette'

describe('Match my desktop', () => {
  it('reads the GTK accent noctalia writes', () => {
    const css = '@define-color accent_color #e467b2;\n@define-color accent_bg_color #E467B2;'
    expect(readGtkAccent(css)).toBe('#e467b2')
    expect(readGtkAccent('@define-color accent_color #abc;')).toBe('#aabbcc')
    expect(readGtkAccent('body { color: red }')).toBeNull()
  })

  it('lifts a dark desktop colour, and falls back to Emilia without one', () => {
    const dark = capsuleColours({
      accent: 'desktop',
      customAccent: '',
      desktopColour: '#200717'
    }).accent
    expect(dark).not.toBe('#200717')
    expect(capsuleColours({ accent: 'desktop', customAccent: '' }).accent).toBe('#b48cff')
  })
})

describe('the palette sets settings', () => {
  it('offers every option of the listed settings, never "custom"', () => {
    const ids = paletteCommands().map((c) => c.id)
    expect(ids).toContain('set:pill.skin=vinyl')
    expect(ids).toContain('set:appearance.capsuleAccent=desktop')
    expect(ids.some((id) => id.endsWith('=custom'))).toBe(false)
  })

  it('accepts only listed settings and their own options', () => {
    expect(readSetCommand('set:pill.skin=vinyl')).toEqual({ key: 'pill.skin', value: 'vinyl' })
    expect(readSetCommand('set:pill.skin=nope')).toBeNull()
    expect(readSetCommand('set:general.sleepTimer=30')).toBeNull()
    expect(readSetCommand('set:pill.skin=vinyl;x')).toBeNull()
  })

  it('finds them by typing', () => {
    expect(searchPalette('skin vinyl')[0]?.id).toBe('set:pill.skin=vinyl')
  })

  it('puts recent commands first on an empty query', () => {
    const shown = searchPalette('', 9, ['action:focus', 'gone:thing'])
    expect(shown[0]).toMatchObject({ id: 'action:focus', hint: 'Recent' })
    expect(shown.filter((c) => c.id === 'action:focus')).toHaveLength(1)
  })
})
