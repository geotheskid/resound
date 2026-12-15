/**
 * "Capsule look": the listener's tuning for the Re:Zero themes, turned into CSS variables.
 *
 * The themes (resources/themes/rezero*.css) draw every colour, blur and radius from `--rz-*`
 * variables with defaults on `:root`. This writes the listener's values on `html:root`, which is
 * more specific, so they win whatever order the sheets arrive in. Pure, so it is tested without
 * Electron, and every value that reaches CSS is checked or clamped first: a hand-edited settings
 * file must not be able to write arbitrary CSS into SoundCloud's page.
 */

export type CapsuleAccent =
  | 'emilia'
  | 'rem'
  | 'ram'
  | 'beatrice'
  | 'satella'
  | 'return'
  | 'echidna'
  | 'subaru'
  | 'roswaal'
  | 'crusch'
  | 'felt'
  | 'priscilla'
  | 'puck'
  | 'garfiel'
  | 'otto'
  | 'wilhelm'
  | 'anastasia'
  | 'desktop'
  | 'artwork'
  | 'custom'

/** The accents drawn from a fixed pair of colours (not the artwork's, nor the listener's own). */
export type PresetAccent = Exclude<CapsuleAccent, 'custom' | 'artwork' | 'desktop'>

/** Each accent is two colours: the main one, and the one gradients and the night glow fade to. */
export const CAPSULE_ACCENTS: Record<PresetAccent, [string, string]> = {
  // Silver-violet half-elf moonlight.
  emilia: ['#b48cff', '#d9ccff'],
  // Clear sky blue.
  rem: ['#6fa8ff', '#9fd0ff'],
  // Cherry-blossom pink.
  ram: ['#ff8fb8', '#ffc3d9'],
  // Library candle gold.
  beatrice: ['#ffd36e', '#ffb3d1'],
  // The Witch of Envy's shadow: deep violet into black-purple.
  satella: ['#9b5cff', '#5b2bd6'],
  // Return by Death: crimson.
  return: ['#ff3b5c', '#9b1030'],
  // The Witch of Greed: snow white with a cold blue edge.
  echidna: ['#e8e8f6', '#8fa3c8'],
  // The tracksuit: convenience-store orange.
  subaru: ['#ff9a3c', '#ffd08a'],
  // The clown's mismatched eyes: indigo into gold.
  roswaal: ['#8d8bff', '#ffd36e'],
  // The Duke's emerald.
  crusch: ['#3ddc97', '#a6f5cf'],
  // The slums' red.
  felt: ['#ff6464', '#ffb38a'],
  // The Sun Princess: burning orange-crimson.
  priscilla: ['#ff6b3d', '#ffcf5c'],
  // The great spirit's fire.
  puck: ['#ff8a5c', '#9fd0ff'],
  // The Shield of Sanctuary: gold.
  garfiel: ['#ffc23d', '#fff0a8'],
  // The merchant's teal.
  otto: ['#3cd6d0', '#b5fff6'],
  // The Sword Devil's steel.
  wilhelm: ['#a9bcd4', '#e3ecf7'],
  // The Hoshin merchant's mint.
  anastasia: ['#7ff0c2', '#c9fff0']
}

/** The seven asked about in the setup screens: more would not fit on one screen there. */
export const SETUP_ACCENTS: PresetAccent[] = [
  'emilia',
  'rem',
  'ram',
  'beatrice',
  'satella',
  'return',
  'echidna'
]

export const CAPSULE_ACCENT_OPTIONS = [
  'emilia',
  'rem',
  'ram',
  'beatrice',
  'satella',
  'return',
  'echidna',
  'subaru',
  'roswaal',
  'crusch',
  'felt',
  'priscilla',
  'puck',
  'garfiel',
  'otto',
  'wilhelm',
  'anastasia',
  'desktop',
  'artwork',
  'custom'
] as const

export const CAPSULE_ACCENT_LABELS: Record<CapsuleAccent, string> = {
  emilia: 'Emilia — silver violet',
  rem: 'Rem — sky blue',
  ram: 'Ram — blossom pink',
  beatrice: 'Beatrice — candle gold',
  satella: 'Satella — shadow violet',
  return: 'Return by Death — crimson',
  echidna: 'Echidna — snow white',
  subaru: 'Subaru — tracksuit orange',
  roswaal: 'Roswaal — indigo and gold',
  crusch: 'Crusch — emerald',
  felt: 'Felt — slum red',
  priscilla: 'Priscilla — sun orange',
  puck: 'Puck — spirit fire',
  garfiel: 'Garfiel — shield gold',
  otto: 'Otto — merchant teal',
  wilhelm: 'Wilhelm — sword steel',
  anastasia: 'Anastasia — mint',
  desktop: 'Match my desktop',
  artwork: 'Match the artwork',
  custom: 'Your own colour'
}

export type CapsuleOptions = {
  accent: string
  /** `#rrggbb` (or `#rgb`) used when `accent` is `custom`. Anything else falls back to Emilia. */
  customAccent: string
  /** Backdrop blur, px. */
  blur: number
  /** How solid the glass is, 0–100. */
  glass: number
  /** 0 is square corners, 100 the roundest; buttons stay capsules above 0. */
  roundness: number
  /** Accent glow on edges and buttons, 0–100. */
  glow: number
  /** The two moons of accent light behind the page. */
  ambient: boolean
  /** The playing artwork's colour (`#rrggbb`), used when `accent` is `artwork`. */
  artworkColour?: string
  /** The desktop's GTK accent (`#rrggbb`), used when `accent` is `desktop`. */
  desktopColour?: string
}

/** Whether a theme id is one of ours, so the tuning is only sent where something reads it. */
export function isCapsuleTheme(id: unknown): boolean {
  return typeof id === 'string' && (id === 'rezero' || id.startsWith('rezero-'))
}

/** `#rgb` or `#rrggbb` to `#rrggbb`, lowercase, or null for anything else. */
export function readHex(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const text = value.trim().toLowerCase()
  if (/^#[0-9a-f]{6}$/.test(text)) return text
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(text)
  if (short) return `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`
  return null
}

export function hexToRgb(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** Mix a colour towards white (amount > 0) or black (amount < 0), 0–1. */
function shade(hex: string, amount: number): string {
  const target = amount > 0 ? 255 : 0
  const a = Math.abs(amount)
  const out = hexToRgb(hex).map((c) => Math.round(c + (target - c) * a))
  return `#${out.map((c) => c.toString(16).padStart(2, '0')).join('')}`
}

/** The two accent colours the options ask for. */
export function capsuleColours(
  options: Pick<CapsuleOptions, 'accent' | 'customAccent' | 'artworkColour' | 'desktopColour'>
): {
  accent: string
  accent2: string
} {
  if (options.accent === 'custom') {
    const hex = readHex(options.customAccent)
    if (hex) return { accent: hex, accent2: shade(hex, 0.4) }
  }
  if (options.accent === 'artwork' || options.accent === 'desktop') {
    // Lifted until it reads on the near-black, as a dark sleeve's colour would vanish there.
    const hex = readHex(
      options.accent === 'artwork' ? options.artworkColour : options.desktopColour
    )
    if (hex) {
      let lifted = hex
      for (let i = 0; i < 10 && contrastOnVoid(lifted) < 4.5; i++) lifted = shade(lifted, 0.2)
      return { accent: lifted, accent2: shade(lifted, 0.45) }
    }
  }
  const pair = CAPSULE_ACCENTS[options.accent as PresetAccent] ?? CAPSULE_ACCENTS.emilia
  return { accent: pair[0], accent2: pair[1] }
}

const clamp = (n: number, lo: number, hi: number): number =>
  Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo

/** The `--rz-*` variables for SoundCloud's page. */
export function capsuleCss(options: CapsuleOptions): string {
  const { accent, accent2 } = capsuleColours(options)
  const roundness = clamp(options.roundness, 0, 100)
  const vars = [
    `--rz-accent: ${accent}`,
    `--rz-accent-rgb: ${hexToRgb(accent).join(' ')}`,
    `--rz-accent-rgbc: ${hexToRgb(accent).join(', ')}`,
    `--rz-accent-2: ${accent2}`,
    `--rz-accent-2-rgb: ${hexToRgb(accent2).join(' ')}`,
    `--rz-blur: ${Math.round(clamp(options.blur, 0, 40))}px`,
    `--rz-glass-alpha: ${(clamp(options.glass, 0, 100) / 100).toFixed(2)}`,
    `--rz-radius: ${Math.round((roundness / 100) * 32)}px`,
    `--rz-pill: ${roundness === 0 ? '0px' : '999px'}`,
    `--rz-glow: ${(clamp(options.glow, 0, 100) / 100).toFixed(2)}`,
    `--rz-ambient: ${options.ambient ? 1 : 0}`
  ]
  return `html:root {\n  ${vars.join(';\n  ')};\n}\n`
}

/**
 * Our own windows (the bar, Settings, menus) in the same accent. Tokens only, like a theme's
 * chrome section. Every accent on offer is light enough for 3:1 on the theme's near-black; a
 * custom one too dark for that is lifted until it is, so the focus ring never disappears.
 */
export function capsuleChromeCss(options: CapsuleOptions): string {
  let { accent } = capsuleColours(options)
  for (let i = 0; i < 10 && contrastOnVoid(accent) < 3; i++) accent = shade(accent, 0.2)
  const rgb = hexToRgb(accent).join(' ')
  const roundness = clamp(options.roundness, 0, 100)
  return (
    `:root {\n  --bsc-accent: ${accent};\n  --bsc-focus: ${accent};\n` +
    `  --bsc-bg-hover: rgb(${rgb} / 12%);\n` +
    `  --bsc-radius: ${roundness === 0 ? '2px' : '999px'};\n` +
    `  --bsc-radius-card: ${Math.round((roundness / 100) * 20)}px;\n}\n`
  )
}

function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((c) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Contrast of a colour on the themes' chrome background, #07070b. */
export function contrastOnVoid(hex: string): number {
  const a = luminance(hex)
  const b = luminance('#07070b')
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}
