import { SETTINGS, SETTING_KEYS, type SettingKey, type Settings } from './settings-schema'

/**
 * One-click looks at the top of Settings → Customize. A preset first puts every Customize setting
 * (and the accent) back to its default, then sets its own, so two presets never mix. Data only:
 * `look-presets.test.ts` checks every value is one its setting accepts.
 */

export type LookPreset = {
  id: string
  name: string
  description: string
  values: Partial<Settings>
}

export const LOOK_PRESETS: LookPreset[] = [
  {
    id: 'moonlit',
    name: 'Moonlit',
    description: 'ReSound as it comes: silver violet, curtains and capsules.',
    values: {}
  },
  {
    id: 'green-room',
    name: 'Green room',
    description: 'Emerald and the cover’s colours washing down the page, Spotify-style.',
    values: {
      'appearance.capsuleAccent': 'crusch',
      'look.pageBackground': 'artwork',
      'look.font': 'geometric',
      'look.playBar': 'flat',
      'look.tileRadius': 8,
      'look.pageRadius': 12,
      'look.frameGap': 8,
      'look.scrollbar': 'hidden',
      'look.curtain': 'fade',
      'look.curtainColour': 'black',
      'pill.colour': 'black',
      'pill.artShape': 'rounded',
      'pill.artSpin': false
    }
  },
  {
    id: 'match-the-music',
    name: 'Match the music',
    description: 'Every colour follows the cover of what is playing.',
    values: {
      'appearance.capsuleAccent': 'artwork',
      'look.pageBackground': 'artwork',
      'look.frameColour': 'glow',
      'look.curtainColour': 'artwork',
      'pill.colour': 'artwork'
    }
  },
  {
    id: 'neon',
    name: 'Neon Rem',
    description: 'Sky blue, a glowing frame and a slow aurora behind the page.',
    values: {
      'appearance.capsuleAccent': 'rem',
      'appearance.capsuleGlow': 90,
      'look.pageBackground': 'aurora',
      'look.frameColour': 'glow',
      'look.tileHover': 'glow',
      'look.curtain': 'iris',
      'look.equaliser': 'wave'
    }
  },
  {
    id: 'crimson',
    name: 'Return by Death',
    description: 'Crimson curtains, a serif and a page tinted red.',
    values: {
      'appearance.capsuleAccent': 'return',
      'look.pageBackground': 'tint',
      'look.frameColour': 'tint',
      'look.font': 'serif',
      'look.curtain': 'curtains',
      'look.tileHover': 'zoom',
      'pill.colour': 'accent'
    }
  },
  {
    id: 'cosy',
    name: 'Candlelight',
    description: 'Gold, rounded type, roomy spacing and very soft corners.',
    values: {
      'appearance.capsuleAccent': 'beatrice',
      'look.font': 'rounded',
      'look.density': 'spacious',
      'look.pageRadius': 32,
      'look.tileRadius': 24,
      'look.frameGap': 14,
      'look.curtain': 'blinds',
      'pill.progress': 'fill'
    }
  },
  {
    id: 'minimal',
    name: 'Minimal',
    description: 'Snow white on black, no shadows, gentle motion, nothing extra.',
    values: {
      'appearance.capsuleAccent': 'echidna',
      'appearance.capsuleGlow': 10,
      'appearance.capsuleAmbient': false,
      'look.boldTitles': false,
      'look.frameGap': 6,
      'look.pageRadius': 14,
      'look.tileRadius': 6,
      'look.tileHover': 'none',
      'look.artworkShadows': false,
      'look.playBar': 'minimal',
      'look.progress': 'thin',
      'look.motion': 'gentle',
      'look.curtain': 'fade',
      'look.curtainColour': 'black',
      'look.curtainMark': false,
      'look.playingPulse': false,
      'look.sidebarHeadings': false,
      'look.equaliser': 'dots',
      'pill.colour': 'black',
      'pill.glow': false
    }
  },
  {
    id: 'witch',
    name: 'Witch’s shadow',
    description: 'Deep violet, a glowing frame, monospace and quick motion.',
    values: {
      'appearance.capsuleAccent': 'satella',
      'look.frameColour': 'glow',
      'look.font': 'mono',
      'look.speed': 150,
      'look.curtain': 'zoom',
      'look.tileHover': 'glow',
      'pill.colour': 'glass'
    }
  },
  // Character packs (0.11.0): each one a whole look — colour, curtains, icon and wallpaper.
  {
    id: 'pack-emilia',
    name: 'Emilia pack',
    description: 'Silver and violet, ice-crystal curtains, a crystal icon and falling snow.',
    values: {
      'appearance.capsuleAccent': 'emilia',
      'look.curtainPattern': 'ice',
      'look.moon': 'crystal',
      'look.wallpaper': 'snow',
      'look.frameColour': 'glow',
      'look.font': 'rounded',
      'pill.skin': 'crystal'
    }
  },
  {
    id: 'pack-rem',
    name: 'Rem pack',
    description: 'Sky blue, frosted curtains, a star icon, soft rain and a glass pill.',
    values: {
      'appearance.capsuleAccent': 'rem',
      'look.curtainPattern': 'ice',
      'look.moon': 'star',
      'look.wallpaper': 'rain',
      'look.tileHover': 'glow',
      'pill.colour': 'glass'
    }
  },
  {
    id: 'pack-ram',
    name: 'Ram pack',
    description: 'Pink, roses on the curtains, petals and a sharp serif.',
    values: {
      'appearance.capsuleAccent': 'ram',
      'look.curtainPattern': 'roses',
      'look.moon': 'flower',
      'look.wallpaper': 'petals',
      'look.font': 'serif',
      'look.curtain': 'blinds'
    }
  },
  {
    id: 'pack-beatrice',
    name: 'Beatrice pack',
    description: 'Library gold, clockwork curtains, a star and dust in the lamplight.',
    values: {
      'appearance.capsuleAccent': 'beatrice',
      'look.curtainPattern': 'clockwork',
      'look.moon': 'star',
      'look.wallpaper': 'particles',
      'look.font': 'serif',
      'pill.skin': 'cassette'
    }
  },
  {
    id: 'pack-echidna',
    name: 'Echidna pack',
    description: 'Snow white on black, starry curtains and a night sky that twinkles.',
    values: {
      'appearance.capsuleAccent': 'echidna',
      'look.curtainPattern': 'stars',
      'look.moon': 'moon',
      'look.wallpaper': 'stars',
      'look.frameColour': 'tint',
      'pill.skin': 'vinyl'
    }
  },
  {
    id: 'pack-satella',
    name: 'Satella pack',
    description: 'The witch’s shadow: deep violet, flames and a glowing frame.',
    values: {
      'appearance.capsuleAccent': 'satella',
      'look.curtainPattern': 'flames',
      'look.moon': 'flame',
      'look.wallpaper': 'fireflies',
      'look.frameColour': 'glow',
      'look.font': 'mono'
    }
  },
  {
    id: 'pack-puck',
    name: 'Puck pack',
    description: 'The little spirit: warm and cosy, round type, fireflies and a walkman.',
    values: {
      'appearance.capsuleAccent': 'puck',
      'look.curtainPattern': 'stars',
      'look.moon': 'star',
      'look.wallpaper': 'fireflies',
      'look.font': 'rounded',
      'pill.skin': 'walkman'
    }
  },
  {
    id: 'pack-subaru',
    name: 'Subaru pack',
    description: 'Tracksuit orange, clockwork curtains, falling leaves and a vinyl pill.',
    values: {
      'appearance.capsuleAccent': 'subaru',
      'look.curtainPattern': 'clockwork',
      'look.moon': 'moon',
      'look.wallpaper': 'leaves',
      'look.curtain': 'curtains',
      'pill.skin': 'vinyl'
    }
  }
]

/**
 * Customize and Pill settings a look never touches: where the pill sits, its shape and what it shows, which look the day and night
 * switch between, focus mode, sharing the colour, and your own picture as the icon.
 */
export const KEPT_BY_PRESETS: readonly SettingKey[] = [
  'look.dayNight',
  'look.dayLook',
  'look.nightLook',
  'look.dayStarts',
  'look.nightStarts',
  'look.focusMode',
  'look.exportColours',
  'pill.snap',
  'pill.rememberPosition',
  'pill.screen',
  'pill.hideOnWorkspaces',
  'pill.clickThrough',
  // The shape you stretched it to, and what you chose it should show (Settings → Pill).
  'pill.size',
  'pill.width',
  'pill.height',
  'pill.grips',
  'pill.lyrics',
  'pill.visualizer',
  'pill.actions'
]

/** The settings a preset resets before setting its own: all of Customize, and the accent's. */
export const PRESET_KEYS: SettingKey[] = SETTING_KEYS.filter(
  (key) =>
    ((SETTINGS[key].section === 'customize' || SETTINGS[key].section === 'pill') &&
      !KEPT_BY_PRESETS.includes(key)) ||
    key === 'appearance.capsuleAccent' ||
    key === 'appearance.capsuleGlow' ||
    key === 'appearance.capsuleAmbient'
)

/** Everything a preset writes: the defaults of `PRESET_KEYS`, then its own values. */
export function presetValues(preset: LookPreset): Partial<Record<SettingKey, unknown>> {
  const out: Partial<Record<SettingKey, unknown>> = {}
  for (const key of PRESET_KEYS) out[key] = SETTINGS[key].default
  return { ...out, ...preset.values }
}

/** Whether the stored settings are exactly this preset (its card is then marked chosen). */
export function isPresetOn(preset: LookPreset, values: Settings): boolean {
  const want = presetValues(preset)
  return PRESET_KEYS.every((key) => values[key] === want[key])
}
