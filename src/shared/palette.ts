/**
 * The command palette (Ctrl+K, renderer/palette): every command it offers, how they are found by
 * typing, and the one check main makes on what comes back. Pure and tested.
 */

import { LOOK_PRESETS } from './look-presets'
import { SECTIONS, SECTION_LABELS, SETTINGS, type SettingKey } from './settings-schema'

export type PaletteKind = 'page' | 'action' | 'look' | 'settings' | 'set' | 'search'

export type PaletteCommand = {
  id: string
  kind: PaletteKind
  label: string
  /** Extra words it is found by. */
  words: string
  /** Shown at the right: a key, or what it is. */
  hint: string
}

const PAGES: [string, string, string][] = [
  ['home', 'Home', 'discover start'],
  ['feed', 'Feed', 'stream following new'],
  ['library', 'Library', 'collection'],
  ['likes', 'Likes', 'liked hearts loved'],
  ['playlists', 'Playlists', 'sets albums'],
  ['albums', 'Albums', 'records'],
  ['stations', 'Stations', 'radio'],
  ['following', 'Following', 'artists people'],
  ['history', 'Listening history on SoundCloud', 'recently played'],
  ['upload', 'Upload', 'post share']
]

/** SoundCloud's own pages, by command id: always soundcloud.com, built here, never from input. */
export const PAGE_URLS: Record<string, string> = {
  home: 'https://soundcloud.com/discover',
  feed: 'https://soundcloud.com/feed',
  library: 'https://soundcloud.com/you/library',
  likes: 'https://soundcloud.com/you/likes',
  playlists: 'https://soundcloud.com/you/sets',
  albums: 'https://soundcloud.com/you/albums',
  stations: 'https://soundcloud.com/you/stations',
  following: 'https://soundcloud.com/you/following',
  history: 'https://soundcloud.com/you/history',
  upload: 'https://soundcloud.com/upload'
}

const ACTIONS: [string, string, string, string][] = [
  ['play-pause', 'Play or pause', 'resume stop toggle', 'Space'],
  ['next', 'Next track', 'skip forward', ''],
  ['previous', 'Previous track', 'back rewind', ''],
  ['same-vibe', 'Same vibe radio', 'station similar recommended like this', ''],
  ['copy-link', 'Copy the track’s link', 'share url', ''],
  ['copy-link-time', 'Copy the link at this moment', 'share timestamp url', ''],
  ['card-copy', 'Copy a now-playing card', 'share picture image', ''],
  ['card-save', 'Save a now-playing card', 'share picture image png', ''],
  ['lyrics', 'Show or hide the lyrics', 'words lrc', ''],
  ['showcase', 'Full-screen showcase', 'cover big', ''],
  ['focus', 'Focus mode', 'zen dim concentrate', 'Ctrl+Shift+M'],
  ['pill', 'Fold into the pill', 'mini player small', 'Ctrl+Shift+P'],
  ['listening', 'Your listening', 'stats wrapped history achievements ratings', ''],
  ['pin-current', 'Pin this page to the sidebar', 'favourite bookmark', ''],
  ['hide-artist', 'Hide the playing artist', 'block mute never', ''],
  ['sleep-30', 'Sleep in 30 minutes', 'timer stop', ''],
  ['sleep-track', 'Sleep after this track', 'timer stop end', ''],
  ['sleep-off', 'Cancel the sleep timer', 'timer', ''],
  ['reload', 'Reload SoundCloud', 'refresh', 'Ctrl+R'],
  ['shortcuts', 'Keyboard shortcuts', 'keys hotkeys bindings help', ''],
  ['click-through', 'Let clicks pass through the pill', 'ghost overlay click-through', '']
]

/**
 * Settings the palette can change in one go ("Pill skin: Vinyl"), each with the words it is found
 * by. Only these keys: main checks a `set:` command against this list before writing anything.
 */
export const PALETTE_SETTINGS: [SettingKey, string, string][] = [
  ['pill.size', 'Pill size', 'mini player small large dot'],
  ['pill.skin', 'Pill skin', 'mini player style'],
  ['look.wallpaper', 'Wallpaper', 'background behind animated'],
  ['look.curtainPattern', 'Curtain pattern', 'curtains open close'],
  ['look.moon', 'Icon', 'logo mark moon'],
  ['appearance.capsuleAccent', 'Accent', 'colour color theme']
]

/** Every `set:key=value` command: one per option of each setting above. */
function settingCommands(): PaletteCommand[] {
  const out: PaletteCommand[] = []
  for (const [key, name, words] of PALETTE_SETTINGS) {
    const def = SETTINGS[key] as {
      options?: readonly string[]
      labels?: Record<string, string>
    }
    for (const value of def.options ?? []) {
      // A picture of your own is chosen in Settings, not here.
      if (value === 'custom') continue
      out.push({
        id: `set:${key}=${value}`,
        kind: 'set',
        label: `${name}: ${def.labels?.[value] ?? value}`,
        words: `${words} set change`,
        hint: 'Set'
      })
    }
  }
  return out
}

/** A `set:` command's setting and value, or null for anything not on the list. */
export function readSetCommand(id: string): { key: SettingKey; value: string } | null {
  const match = /^set:([\w.]+)=([\w-]+)$/.exec(id)
  if (!match) return null
  const key = match[1] as SettingKey
  if (!PALETTE_SETTINGS.some(([k]) => k === key)) return null
  const def = SETTINGS[key] as { options?: readonly string[] }
  return def.options?.includes(match[2]!) ? { key, value: match[2]! } : null
}

export function paletteCommands(): PaletteCommand[] {
  return [
    ...PAGES.map(([id, label, words]) => ({
      id: `page:${id}`,
      kind: 'page' as const,
      label,
      words,
      hint: 'Page'
    })),
    ...ACTIONS.map(([id, label, words, hint]) => ({
      id: `action:${id}`,
      kind: 'action' as const,
      label,
      words,
      hint
    })),
    ...LOOK_PRESETS.map((preset) => ({
      id: `look:${preset.id}`,
      kind: 'look' as const,
      label: `Look: ${preset.name}`,
      words: `${preset.description} theme colour style`,
      hint: 'Look'
    })),
    ...SECTIONS.map((section) => ({
      id: `settings:${section}`,
      kind: 'settings' as const,
      label: `Settings: ${SECTION_LABELS[section]}`,
      words: 'preferences options',
      hint: 'Settings'
    })),
    ...settingCommands()
  ]
}

/**
 * The commands that match what is typed: every word must be found in the label or its words, and
 * label matches (then those at the start) come first. An empty query gives the first few of each
 * kind. A query always ends with "Search SoundCloud for …".
 */
export function searchPalette(
  query: string,
  limit = 9,
  recent: readonly string[] = []
): PaletteCommand[] {
  const all = paletteCommands()
  const q = query.trim().toLowerCase()
  if (!q) {
    // What you ran last comes first, then the pages and actions.
    const mine = recent
      .map((id) => all.find((c) => c.id === id))
      .filter((c): c is PaletteCommand => c !== undefined)
      .slice(0, 4)
      .map((c) => ({ ...c, hint: 'Recent' }))
    const rest = all.filter(
      (c) => (c.kind === 'page' || c.kind === 'action') && !mine.some((m) => m.id === c.id)
    )
    return [...mine, ...rest].slice(0, limit)
  }
  const words = q.split(/\s+/)
  const scored = all
    .map((command) => {
      const label = command.label.toLowerCase()
      const hay = `${label} ${command.words.toLowerCase()}`
      if (!words.every((w) => hay.includes(w))) return null
      let score = 0
      if (label.startsWith(q)) score += 4
      else if (label.includes(q)) score += 2
      if (words.every((w) => label.includes(w))) score += 1
      return { command, score }
    })
    .filter((x): x is { command: PaletteCommand; score: number } => x !== null)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.command)
    .slice(0, limit - 1)
  return [
    ...scored,
    {
      id: 'search',
      kind: 'search',
      label: `Search SoundCloud for “${query.trim().slice(0, 60)}”`,
      words: '',
      hint: 'Enter'
    }
  ]
}

/** What main runs: a known command id, and for a search its words (at most 200 characters). */
export function readPaletteRun(id: unknown, arg: unknown): { id: string; arg: string } | null {
  if (typeof id !== 'string') return null
  const known = id === 'search' || paletteCommands().some((c) => c.id === id)
  if (!known) return null
  const text = typeof arg === 'string' ? arg.trim().slice(0, 200) : ''
  if (id === 'search' && !text) return null
  return { id, arg: text }
}

/** SoundCloud's search page for some words. */
export function searchUrl(query: string): string {
  return `https://soundcloud.com/search?${new URLSearchParams({ q: query.trim().slice(0, 200) }).toString()}`
}

/** A track's link that starts at a moment: SoundCloud reads `#t=1:23`. */
export function linkAtTime(url: string, seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  return `${url.split('#')[0]}#t=${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** SoundCloud's tracks like this one. */
export function sameVibeUrl(trackUrl: string): string | null {
  try {
    const u = new URL(trackUrl)
    if (u.hostname !== 'soundcloud.com') return null
    const parts = u.pathname.split('/').filter(Boolean)
    if (parts.length !== 2) return null
    // The track's "Related tracks" page: SoundCloud's own list of what sounds like it.
    return `https://soundcloud.com/${parts[0]!}/${parts[1]!}/recommended`
  } catch {
    return null
  }
}
