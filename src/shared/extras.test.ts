import { describe, expect, it } from 'vitest'
import { batterySaved } from './battery'
import {
  anchorBottomCentre,
  clampInto,
  moveCommand,
  parseWorkspaces,
  snapPosition,
  workspaceFromEvent
} from './hyprland'
import { effectiveWallpaper, lookForHour, seasonalWallpaper, wallpaperCss } from './look-extras'
import { exportLook, importLook } from './look-share'
import { linkAtTime, readPaletteRun, sameVibeUrl, searchPalette, searchUrl } from './palette'
import { defaults } from './settings-schema'
import { eqPresetFilters, isNight, sleepFadeLevel } from './sound'

/* 0.11.0's pure helpers, one block each. */

describe('Hyprland', () => {
  it('keeps the bottom centre where it is as the pill grows and shrinks', () => {
    const pill = { x: 447, y: 524, width: 472, height: 108 }
    const open = anchorBottomCentre(pill, 472, 344)
    expect(open).toEqual({ x: 447, y: 288, width: 472, height: 344 })
    expect(anchorBottomCentre(open, 472, 108)).toEqual(pill)
    // A dot opening sideways stays centred too.
    expect(anchorBottomCentre({ x: 645, y: 556, width: 76, height: 76 }, 332, 96)).toEqual({
      x: 517,
      y: 536,
      width: 332,
      height: 96
    })
  })

  it('snaps near an edge or corner, and leaves the middle alone', () => {
    const area = { x: 12, y: 12, width: 1342, height: 744 }
    expect(snapPosition({ x: 30, y: 300, width: 400, height: 100 }, area)).toEqual({
      x: 12,
      y: 300
    })
    expect(snapPosition({ x: 250, y: 300, width: 400, height: 100 }, area)).toBeNull()
    // Near the middle, it settles centred: that is where the pill starts.
    expect(snapPosition({ x: 500, y: 300, width: 400, height: 100 }, area)?.x).toBe(483)
  })

  it('keeps a remembered spot on screen', () => {
    const area = { x: 0, y: 0, width: 1366, height: 768 }
    expect(clampInto({ x: 2000, y: -40, width: 472, height: 108 }, area)).toEqual({
      x: 894,
      y: 0
    })
  })

  it('builds the move only for a real window address', () => {
    expect(moveCommand('0xabc', 10.4, 20)).toBe(
      'hl.dsp.window.move({ x = 10, y = 20, window = "address:0xabc" })'
    )
    expect(moveCommand('0xabc"); os.exit()', 1, 1)).toBeNull()
  })

  it('reads workspace lists and events', () => {
    expect(parseWorkspaces(' 5, 6 ,music, bad name!')).toEqual(['5', '6', 'music'])
    expect(parseWorkspaces(undefined)).toEqual([])
    expect(workspaceFromEvent('workspace>>3\n')).toBe('3')
    expect(workspaceFromEvent('activewindow>>x')).toBeNull()
  })
})

describe('the command palette', () => {
  it('finds looks and always offers a search', () => {
    const found = searchPalette('rem')
    expect(found.some((c) => c.label === 'Look: Rem pack')).toBe(true)
    expect(found.at(-1)?.label).toContain('Search SoundCloud')
  })

  it('refuses a command it does not know', () => {
    expect(readPaletteRun('action:nope', '')).toBeNull()
    expect(readPaletteRun(42, '')).toBeNull()
  })

  it('makes SoundCloud links', () => {
    expect(searchUrl('  styx helix ')).toBe('https://soundcloud.com/search?q=styx+helix')
    expect(linkAtTime('https://soundcloud.com/a/b#t=0:01', 83.9)).toBe(
      'https://soundcloud.com/a/b#t=1:23'
    )
    expect(sameVibeUrl('https://soundcloud.com/a/b')).toBe(
      'https://soundcloud.com/a/b/recommended'
    )
    expect(sameVibeUrl('https://soundcloud.com/a/sets/b')).toBeNull()
    expect(sameVibeUrl('https://evil.example/a/b')).toBeNull()
  })
})

describe('sound', () => {
  it('knows the night, across midnight or not', () => {
    expect(isNight(23, 22, 7)).toBe(true)
    expect(isNight(3, 22, 7)).toBe(true)
    expect(isNight(12, 22, 7)).toBe(false)
    expect(isNight(14, 13, 15)).toBe(true)
    expect(isNight(5, 5, 5)).toBe(false)
  })

  it('fades the sleep timer over its last minute', () => {
    expect(sleepFadeLevel(120_000)).toBe(1)
    expect(sleepFadeLevel(30_000)).toBe(0.25)
    expect(sleepFadeLevel(0)).toBe(0)
  })

  it('has filters for every preset, none for off', () => {
    expect(eqPresetFilters('off')).toEqual([])
    for (const preset of ['bass', 'vocal', 'treble', 'night', 'lofi', 'acoustic', 'electronic'])
      expect(eqPresetFilters(preset).length).toBeGreaterThan(0)
  })
})

describe('looks', () => {
  it('picks the season’s wallpaper', () => {
    expect(seasonalWallpaper(0)).toBe('snow')
    expect(seasonalWallpaper(3)).toBe('petals')
    expect(seasonalWallpaper(6)).toBe('fireflies')
    expect(seasonalWallpaper(9)).toBe('leaves')
    expect(effectiveWallpaper('rain', false, 0)).toBe('rain')
    expect(effectiveWallpaper('lava', false, 0)).toBe('none')
  })

  it('draws a wallpaper that stands still with motion off', () => {
    expect(wallpaperCss('none')).toBe('')
    expect(wallpaperCss('snow', 100, true)).toContain('animation: none')
    expect(wallpaperCss('snow')).toContain('@keyframes rs-wall')
  })

  it('switches looks by the hour', () => {
    expect(lookForHour(8, 7, 19, 'day', 'night')).toBe('day')
    expect(lookForHour(21, 7, 19, 'day', 'night')).toBe('night')
  })

  it('shares a look and reads it back, refusing anything else', () => {
    const values = { ...defaults(), 'look.wallpaper': 'snow' as const }
    expect(importLook(exportLook(values))?.['look.wallpaper']).toBe('snow')
    expect(importLook('{"look":{}}')).toBeNull()
    expect(importLook('not json')).toBeNull()
  })

  it('turns the costly animations off on battery only', () => {
    const values = {
      ...defaults(),
      'general.batterySaver': true,
      'look.wallpaper': 'snow' as const
    }
    expect(batterySaved(values, false)['look.wallpaper']).toBe('snow')
    expect(batterySaved(values, true)['look.wallpaper']).toBe('none')
  })
})
