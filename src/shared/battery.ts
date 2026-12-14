import type { Settings } from './settings-schema'

/**
 * General → Save battery when unplugged: what our views and the page are drawn with while the
 * computer runs on battery. The stored settings never change; only what is drawn does.
 */
export function batterySaved(values: Settings, onBattery: boolean): Settings {
  if (!onBattery || !values['general.batterySaver']) return values
  return {
    ...values,
    'look.motion': 'off',
    'look.wallpaper': 'none',
    'look.seasonal': false,
    'look.playingPulse': false,
    'look.clickSounds': false,
    'appearance.capsuleAmbient': false,
    'pill.moodLight': false,
    'pill.artSpin': false
  }
}
