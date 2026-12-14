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
      'pill.size': 'large',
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
      'pill.glow': false,
      'pill.size': 'compact'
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
  }
]

/** The settings a preset resets before setting its own: all of Customize, and the accent's. */
export const PRESET_KEYS: SettingKey[] = SETTING_KEYS.filter(
  (key) =>
    SETTINGS[key].section === 'customize' ||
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
