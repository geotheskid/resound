import {
  effectiveWallpaper,
  LIQUID_GLASS_CSS,
  LIQUID_GLASS_PAGE_CSS,
  pointerCss,
  wallpaperCss
} from './look-extras'
import type { Settings } from './settings-schema'

/**
 * Settings → Customize, turned into what each place needs: CSS for SoundCloud's page (after the
 * theme, so it wins), tokens for our own views, and the numbers main lays the window out with.
 *
 * Pure, so it is tested without Electron. Nothing a hand-edited settings file holds reaches CSS
 * unchecked: every value is one of a fixed set of words, or a number clamped to its range, and
 * the font stacks are written here, never taken from the settings.
 */

export type Look = {
  pageBackground: Settings['look.pageBackground']
  frameColour: Settings['look.frameColour']
  font: Settings['look.font']
  boldTitles: boolean
  density: Settings['look.density']
  frameGap: number
  pageRadius: number
  sidebarSide: Settings['look.sidebarSide']
  sidebarHeadings: boolean
  sidebarBrand: boolean
  sidebarNowPlaying: boolean
  tileRadius: number
  tileHover: Settings['look.tileHover']
  artworkShadows: boolean
  playBar: Settings['look.playBar']
  progress: Settings['look.progress']
  scrollbar: Settings['look.scrollbar']
  hideSuggestions: boolean
  accentLinks: boolean
  smoothScroll: boolean
  motion: Settings['look.motion']
  speed: number
  curtain: Settings['look.curtain']
  curtainColour: Settings['look.curtainColour']
  curtainMark: boolean
  sidebarIndicator: boolean
  pressFeedback: boolean
  playingPulse: boolean
  equaliser: Settings['look.equaliser']
  // 0.11.0
  wallpaper: Settings['look.wallpaper']
  seasonal: boolean
  curtainPattern: Settings['look.curtainPattern']
  typewriter: boolean
  moon: Settings['look.moon']
  liquidGlass: boolean
  glassSidebar: number
  uiScale: number
  cursor: Settings['look.cursor']
  clickSounds: boolean
  clickVolume: number
  focusMode: boolean
}

export function readLook(s: Settings): Look {
  return {
    pageBackground: s['look.pageBackground'],
    frameColour: s['look.frameColour'],
    font: s['look.font'],
    boldTitles: s['look.boldTitles'],
    density: s['look.density'],
    frameGap: clamp(s['look.frameGap'], 0, 24),
    pageRadius: clamp(s['look.pageRadius'], 0, 36),
    sidebarSide: s['look.sidebarSide'],
    sidebarHeadings: s['look.sidebarHeadings'],
    sidebarBrand: s['look.sidebarBrand'],
    sidebarNowPlaying: s['look.sidebarNowPlaying'],
    tileRadius: clamp(s['look.tileRadius'], 0, 28),
    tileHover: s['look.tileHover'],
    artworkShadows: s['look.artworkShadows'],
    playBar: s['look.playBar'],
    progress: s['look.progress'],
    scrollbar: s['look.scrollbar'],
    hideSuggestions: s['look.hideSuggestions'],
    accentLinks: s['look.accentLinks'],
    smoothScroll: s['look.smoothScroll'],
    motion: s['look.motion'],
    speed: clamp(s['look.speed'], 50, 200),
    curtain: s['look.curtain'],
    curtainColour: s['look.curtainColour'],
    curtainMark: s['look.curtainMark'],
    sidebarIndicator: s['look.sidebarIndicator'],
    pressFeedback: s['look.pressFeedback'],
    playingPulse: s['look.playingPulse'],
    equaliser: s['look.equaliser'],
    wallpaper: s['look.wallpaper'],
    seasonal: s['look.seasonal'],
    curtainPattern: s['look.curtainPattern'],
    typewriter: s['look.typewriter'],
    moon: s['look.moon'],
    liquidGlass: s['look.liquidGlass'],
    glassSidebar: clamp(s['look.glassSidebar'], 40, 100),
    uiScale: clamp(s['look.uiScale'], 90, 130),
    cursor: s['look.cursor'],
    clickSounds: s['look.clickSounds'],
    clickVolume: clamp(s['look.clickVolume'], 5, 100),
    focusMode: s['look.focusMode']
  }
}

function clamp(n: number, lo: number, hi: number): number {
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : lo
}

/**
 * Each font choice as a stack of fonts commonly installed, best first, ending in a generic
 * family, so it always draws something of that kind. Written here only: never from a setting.
 */
export const FONT_STACKS: Record<Look['font'], string> = {
  system: '',
  rounded:
    "'Nunito', 'Varela Round', 'Quicksand', 'Comfortaa', 'SF Pro Rounded', 'Cantarell', system-ui, sans-serif",
  geometric:
    "'Poppins', 'Montserrat', 'Inter', 'Adwaita Sans', 'Futura', 'Century Gothic', system-ui, sans-serif",
  serif: "'Iowan Old Style', 'Georgia', 'Noto Serif', 'DejaVu Serif', serif",
  mono: "'JetBrains Mono', 'Fira Code', 'Cascadia Code', 'Adwaita Mono', 'DejaVu Sans Mono', monospace"
}

/**
 * How long an animation of `base` ms runs with these settings: scaled by the speed (200% is twice
 * as fast), and nothing at all with animations off. Our views call this for every timed thing.
 */
export function motionMs(base: number, look: Pick<Look, 'motion' | 'speed'>): number {
  if (look.motion === 'off') return 0
  return Math.round((base * 100) / clamp(look.speed, 50, 200))
}

/** The sidebar entries' height for each density, px. */
export const DENSITY_ITEM: Record<Look['density'], number> = {
  compact: 30,
  comfortable: 36,
  spacious: 44
}

/**
 * CSS for SoundCloud's page, after the capsule theme (which defines `--rz-*`) so it wins over the
 * theme's own rules. Reads `--bsc-cover` (the playing artwork, set by coverCss) for the artwork
 * background.
 */
export function lookPageCss(look: Look): string {
  const css: string[] = []
  const speed = (ms: number): string => `${motionMs(ms, look)}ms`

  // ── Behind the page ──────────────────────────────────────────────────────────────────────
  if (look.pageBackground === 'tint') {
    css.push(`html {
  background:
    radial-gradient(1400px 900px at 50% -20%, rgb(var(--rz-accent-rgb) / 22%), transparent 70%) fixed,
    linear-gradient(180deg, rgb(var(--rz-accent-rgb) / 9%), rgb(var(--rz-accent-rgb) / 3%)) fixed,
    var(--rz-void) !important;
}`)
  } else if (look.pageBackground === 'artwork') {
    // Spotify's colour wash: the cover, blurred into colour, fading down into black.
    css.push(`html::before {
  content: '';
  position: fixed;
  inset: -120px -120px 30% -120px;
  z-index: -1;
  pointer-events: none;
  background: var(--bsc-cover, none) center / cover no-repeat;
  filter: blur(90px) saturate(1.7) brightness(0.62);
  opacity: 0.75;
  -webkit-mask-image: linear-gradient(180deg, #000 0%, rgb(0 0 0 / 55%) 45%, transparent 100%);
  transition: background-image ${speed(600)};
}`)
  } else if (look.pageBackground === 'aurora') {
    css.push(`html::before {
  content: '';
  position: fixed;
  inset: -20%;
  z-index: -1;
  pointer-events: none;
  background:
    radial-gradient(40% 35% at 20% 30%, rgb(var(--rz-accent-rgb) / 30%), transparent 70%),
    radial-gradient(35% 40% at 80% 20%, rgb(var(--rz-accent-2-rgb) / 24%), transparent 70%),
    radial-gradient(45% 35% at 60% 85%, rgb(var(--rz-accent-rgb) / 18%), transparent 70%);
  filter: blur(40px);
  ${look.motion === 'off' ? '' : `animation: rs-aurora ${Math.round(motionMs(26000, look) || 26000)}ms ease-in-out infinite alternate;`}
}
@keyframes rs-aurora {
  0% { transform: translate(0, 0) rotate(0deg) scale(1); }
  50% { transform: translate(4%, 3%) rotate(8deg) scale(1.08); }
  100% { transform: translate(-3%, 5%) rotate(-6deg) scale(1.04); }
}`)
  }

  // ── Text ────────────────────────────────────────────────────────────────────────────────
  const stack = FONT_STACKS[look.font]
  if (stack) {
    css.push(`html body, html body :is(input, button, textarea, select, h1, h2, h3, h4, a, span, div, p) {
  font-family: ${stack} !important;
}`)
  }
  if (look.boldTitles) {
    css.push(`.soundTitle__title, .playableTile__heading, .playableTile__mainHeading, .mixedModularHome__item h2,
.sc-text-h2, .sc-text-h3, .playbackSoundBadge__titleLink {
  font-weight: 700 !important;
}`)
  }

  // ── Covers ──────────────────────────────────────────────────────────────────────────────
  css.push(`.playbackSoundBadge__avatar, .playbackSoundBadge__avatar .image, .sound__coverArt, .sound__artwork,
.playableTile__artwork, .playableTile__image, .image__full, .sc-artwork, .audibleTile__artwork {
  border-radius: ${look.tileRadius}px !important;
}`)
  // Round avatars stay round whatever the covers do.
  css.push(`.userBadgeListItem__image .sc-artwork, .userAvatarBadge__avatar .sc-artwork,
.sc-artwork.sc-artwork-placeholder-user, .image.m-user, .userAvatar .sc-artwork {
  border-radius: 50% !important;
}`)
  if (look.artworkShadows) {
    css.push(`.playableTile__artwork, .audibleTile__artwork, .sound__coverArt {
  box-shadow: 0 8px 22px rgb(0 0 0 / 45%);
}`)
  }
  const hover =
    look.motion === 'off'
      ? 'none'
      : look.motion === 'gentle' && look.tileHover !== 'none'
        ? 'glow'
        : look.tileHover
  const tiles = '.playableTile:hover :is(.playableTile__artwork, .audibleTile__artwork)'
  if (hover === 'none') {
    css.push(`${tiles}, .audibleTile:hover .audibleTile__artwork {
  transform: none !important;
  ${look.artworkShadows ? '' : 'box-shadow: none !important;'}
}`)
  } else {
    css.push(`.playableTile__artwork, .audibleTile__artwork, .sound__coverArt {
  transition: transform ${speed(220)} cubic-bezier(0.2, 0.8, 0.2, 1), box-shadow ${speed(220)} ease !important;
}`)
    const move =
      hover === 'lift' ? 'translateY(-5px)' : hover === 'zoom' ? 'scale(1.045)' : 'none'
    css.push(`${tiles}, .audibleTile:hover .audibleTile__artwork {
  transform: ${move} !important;
  box-shadow: 0 16px 34px rgb(0 0 0 / 55%), 0 0 calc(var(--rz-glow) * ${hover === 'glow' ? 46 : 26}px) rgb(var(--rz-accent-rgb) / ${hover === 'glow' ? 60 : 40}%) !important;
}`)
  }

  // ── The play bar ────────────────────────────────────────────────────────────────────────
  if (look.playBar === 'flat') {
    css.push(`.playControls__inner::before {
  inset: 0 !important;
  border-radius: 0 !important;
  border-width: 1px 0 0 !important;
}`)
  } else if (look.playBar === 'minimal') {
    css.push(`.playControls__inner::before {
  display: none !important;
}`)
  }
  const thickness = { thin: 1, regular: 0, thick: 5 }[look.progress]
  if (thickness) {
    css.push(`.playbackTimeline__progressBackground, .playbackTimeline__progressBar {
  height: ${thickness}px !important;
  margin-top: ${look.progress === 'thick' ? -2 : 0}px !important;
}`)
  }
  if (look.playingPulse && look.motion === 'full') {
    // The glow is drawn once, on a layer of its own over the button, and only its opacity
    // pulses: animating the button's box-shadow repainted SoundCloud's page on every frame while
    // music played, the dearest thing on a low-end laptop (measured 2026-12-14). Both buttons are
    // already positioned (`.sc-button` is relative), so the layer sits exactly on them.
    css.push(`.playControls__play.playing { position: relative; }
.playControls__play.playing::after, .sc-button-pause::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  box-shadow: 0 0 calc(var(--rz-glow) * 22px + 4px) 2px rgb(var(--rz-accent-rgb) / 45%);
  opacity: 0;
  will-change: opacity;
  animation: rs-pulse ${speed(2400)} ease-in-out infinite;
}
@keyframes rs-pulse {
  0%, 100% { opacity: 0; }
  50% { opacity: 1; }
}`)
  }

  // ── Scrolling ───────────────────────────────────────────────────────────────────────────
  if (look.scrollbar === 'hidden') {
    css.push(`::-webkit-scrollbar {
  width: 0 !important;
  height: 0 !important;
}`)
  } else if (look.scrollbar === 'standard') {
    css.push(`::-webkit-scrollbar {
  width: 12px !important;
  height: 12px !important;
}
::-webkit-scrollbar-thumb {
  background: rgb(255 255 255 / 22%) !important;
  border: 3px solid transparent !important;
  background-clip: content-box !important;
  border-radius: 6px !important;
}`)
  }
  if (look.smoothScroll && look.motion !== 'off') css.push('html { scroll-behavior: smooth; }')

  // ── What the page shows ─────────────────────────────────────────────────────────────────
  if (look.hideSuggestions) {
    css.push(`html body .l-fluid-fixed > .l-sidebar-right {
  display: none !important;
}
html body .l-fluid-fixed > .l-main {
  margin-right: 0 !important;
  width: auto !important;
  border-right: 0 !important;
}`)
  }
  if (look.accentLinks) {
    css.push(`a.sc-link-primary:hover, a.sc-link-secondary:hover, .soundTitle__username:hover,
.soundTitle__title:hover, .playableTile__heading a:hover, .playableTile__usernameHeading:hover {
  color: var(--rz-accent) !important;
}`)
  }
  css.push(`::selection {
  background: rgb(var(--rz-accent-rgb) / 40%);
  color: #fff;
}`)

  // ── Motion across the page ──────────────────────────────────────────────────────────────
  if (look.motion === 'full') {
    // New rows and tiles rise into place as SoundCloud adds them, scrolling included.
    css.push(`.soundList__item, .mixedModularHome__item, .lazyLoadingList__list > li, .searchList__item,
.trackList__item, .userStreamItem {
  animation: rs-rise ${speed(420)} cubic-bezier(0.2, 0.8, 0.2, 1) both;
}
@keyframes rs-rise {
  from { opacity: 0; transform: translateY(14px); }
  to { opacity: 1; transform: none; }
}`)
  } else if (look.motion === 'gentle') {
    css.push(`.soundList__item, .mixedModularHome__item, .lazyLoadingList__list > li, .searchList__item {
  animation: rs-fade ${speed(360)} ease both;
}
@keyframes rs-fade {
  from { opacity: 0; }
}`)
  } else {
    css.push(`html body *, html body *::before, html body *::after, html::before {
  animation: none !important;
  transition: none !important;
}`)
  }

  return css.join('\n')
}

/**
 * The 0.11.0 additions to SoundCloud's page sheet: the animated wallpaper, liquid glass on the
 * play bar, the pointer and focus mode. `accent` is `#rrggbb`, `month` 0 to 11.
 */
export function lookExtrasPageCss(look: Look, accent: string, month: number): string {
  const css: string[] = []
  const wallpaper = effectiveWallpaper(look.wallpaper, look.seasonal, month)
  css.push(wallpaperCss(wallpaper, look.speed, look.motion === 'off'))
  if (look.liquidGlass) css.push(LIQUID_GLASS_PAGE_CSS)
  css.push(pointerCss(look.cursor, accent))
  if (look.focusMode) {
    // Everything but the player bar steps back; pointing at the page brings it forward again.
    css.push(`#content, .l-container {
  opacity: 0.32;
  filter: saturate(0.5) blur(0.5px);
  transition: opacity ${motionMs(600, look)}ms ease, filter ${motionMs(600, look)}ms ease;
}
#content:hover, .l-container:hover {
  opacity: 1;
  filter: none;
}`)
  }
  return css.filter(Boolean).join('\n')
}

/**
 * Tokens for our own views, after the theme's chrome sheet. `--bsc-font` is the one every view
 * already draws its text with.
 */
export function lookChromeCss(look: Look, accent = ''): string {
  const vars = [
    `--rs-title-weight: ${look.boldTitles ? 750 : 600}`,
    `--rs-ui-scale: ${look.uiScale / 100}`,
    `--rs-sidebar-glass: ${look.glassSidebar}%`,
    `--rs-click-volume: ${look.clickSounds ? (look.clickVolume / 100).toFixed(2) : 0}`,
    `--rs-typewriter: ${look.typewriter ? 1 : 0}`
  ]
  const stack = FONT_STACKS[look.font]
  if (stack) vars.push(`--bsc-font: ${stack}`)
  const extra = [
    look.liquidGlass ? LIQUID_GLASS_CSS : '',
    accent ? pointerCss(look.cursor, accent) : ''
  ]
  return [`:root {\n  ${vars.join(';\n  ')};\n}\n`, ...extra].filter(Boolean).join('\n')
}

/**
 * The frame's own sheet (the black band around the page): flat, tinted with the accent, or
 * black with pools of the accent's light. `rgb` is the accent as `r g b`.
 */
export function frameCss(look: Pick<Look, 'frameColour'>, rgb: string): string {
  const safe = /^\d{1,3} \d{1,3} \d{1,3}$/.test(rgb) ? rgb : '180 140 255'
  if (look.frameColour === 'tint') {
    return `html { background: linear-gradient(160deg, rgb(${safe} / 34%), rgb(${safe} / 14%)), #050507 !important; }`
  }
  if (look.frameColour === 'glow') {
    return `html { background:
  radial-gradient(90% 80% at 0% 0%, rgb(${safe} / 62%), transparent 70%),
  radial-gradient(90% 80% at 100% 100%, rgb(${safe} / 55%), transparent 70%),
  linear-gradient(rgb(${safe} / 14%), rgb(${safe} / 14%)),
  #050507 !important; }`
  }
  return 'html { background: #050507 !important; }'
}
