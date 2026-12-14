/**
 * Your listening, kept on this computer only (`<userData>/listening.json`, main/listening.ts):
 * every play with when it started and how much was heard, your own star ratings, notes,
 * folders of tracks, pinned pages, hidden artists and the achievements earned. Nothing here ever
 * leaves the computer.
 *
 * Everything in this file is pure, so the stats, Wrapped and the achievements are tested.
 */

export type TrackRef = {
  /** `https://soundcloud.com/artist/track`, no query. The key everything else is filed under. */
  url: string
  title: string
  artist: string
  artwork: string
}

export type Play = TrackRef & {
  /** When it started, ms since the epoch. */
  at: number
  /** Seconds heard (the furthest point reached while playing). */
  heard: number
  /** The track's length in seconds, 0 when unknown. */
  duration: number
  /** Left early: under 30 seconds, or under a third of a short track. */
  skipped: boolean
}

export type Folder = { id: string; name: string; tracks: TrackRef[] }
export type Pin = { url: string; title: string }
export type HiddenArtist = { slug: string; name: string }

export type ListeningData = {
  plays: Play[]
  ratings: Record<string, number>
  notes: Record<string, string>
  folders: Folder[]
  pins: Pin[]
  hidden: HiddenArtist[]
  /** Achievement id → when it was earned (ms). */
  earned: Record<string, number>
  /** Times "Return by Death" was triggered (the easter egg); an achievement counts it. */
  deaths: number
}

/** Plays kept: about two years of heavy listening, a few MB at most. */
export const MAX_PLAYS = 20_000
export const MAX_FOLDERS = 50
export const MAX_FOLDER_TRACKS = 500
export const MAX_PINS = 12
export const MAX_NOTE = 500
export const MAX_HIDDEN = 200

export function emptyListening(): ListeningData {
  return {
    plays: [],
    ratings: {},
    notes: {},
    folders: [],
    pins: [],
    hidden: [],
    earned: {},
    deaths: 0
  }
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown, max = 400): string => (typeof v === 'string' ? v.slice(0, max) : '')
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

/** Only SoundCloud's own pages are ever filed: everything else is dropped as it is read. */
export function isTrackUrl(url: unknown): url is string {
  return (
    typeof url === 'string' && /^https:\/\/soundcloud\.com\/[^/?#\s]+\/[^/?#\s]+$/.test(url)
  )
}

/** Any page on soundcloud.com (a pin may be a playlist, a profile or a search). */
export function isSoundCloudPage(url: unknown): url is string {
  return typeof url === 'string' && /^https:\/\/soundcloud\.com\/[^\s]*$/.test(url)
}

/** Only artwork from SoundCloud's image host, since our views show it. */
function artworkOf(v: unknown): string {
  const s = str(v, 300)
  return /^https:\/\/i\d*\.sndcdn\.com\/[\w./-]+$/.test(s) ? s : ''
}

function readTrack(v: unknown): TrackRef | null {
  if (!isRecord(v) || !isTrackUrl(v.url)) return null
  return {
    url: v.url,
    title: str(v.title),
    artist: str(v.artist),
    artwork: artworkOf(v.artwork)
  }
}

/** The file as stored, made safe: anything malformed is dropped, never trusted. */
export function readListening(raw: unknown): ListeningData {
  const out = emptyListening()
  if (!isRecord(raw)) return out
  if (Array.isArray(raw.plays)) {
    for (const p of raw.plays.slice(-MAX_PLAYS)) {
      const track = readTrack(p)
      if (!track || !isRecord(p)) continue
      out.plays.push({
        ...track,
        at: num(p.at),
        heard: Math.max(0, num(p.heard)),
        duration: Math.max(0, num(p.duration)),
        skipped: p.skipped === true
      })
    }
  }
  if (isRecord(raw.ratings)) {
    for (const [url, stars] of Object.entries(raw.ratings)) {
      if (
        isTrackUrl(url) &&
        Number.isInteger(stars) &&
        (stars as number) >= 1 &&
        (stars as number) <= 5
      )
        out.ratings[url] = stars as number
    }
  }
  if (isRecord(raw.notes)) {
    for (const [url, text] of Object.entries(raw.notes)) {
      const note = str(text, MAX_NOTE).trim()
      if (isTrackUrl(url) && note) out.notes[url] = note
    }
  }
  if (Array.isArray(raw.folders)) {
    for (const f of raw.folders.slice(0, MAX_FOLDERS)) {
      if (!isRecord(f)) continue
      const id = str(f.id, 40)
      const name = str(f.name, 60).trim()
      if (!/^[a-z0-9-]+$/.test(id) || !name) continue
      const tracks = Array.isArray(f.tracks)
        ? f.tracks
            .map(readTrack)
            .filter((t): t is TrackRef => t !== null)
            .slice(0, MAX_FOLDER_TRACKS)
        : []
      out.folders.push({ id, name, tracks })
    }
  }
  if (Array.isArray(raw.pins)) {
    for (const p of raw.pins.slice(0, MAX_PINS)) {
      if (isRecord(p) && isSoundCloudPage(p.url))
        out.pins.push({ url: p.url, title: str(p.title, 80) || p.url })
    }
  }
  if (Array.isArray(raw.hidden)) {
    for (const h of raw.hidden.slice(0, MAX_HIDDEN)) {
      if (isRecord(h) && isArtistSlug(h.slug))
        out.hidden.push({ slug: h.slug, name: str(h.name, 80) || h.slug })
    }
  }
  if (isRecord(raw.earned)) {
    for (const [id, at] of Object.entries(raw.earned)) {
      if (ACHIEVEMENTS.some((a) => a.id === id)) out.earned[id] = num(at)
    }
  }
  out.deaths = Math.max(0, Math.floor(num(raw.deaths)))
  return out
}

/** A SoundCloud profile's slug: what a hidden artist is matched by in the page's links. */
export function isArtistSlug(v: unknown): v is string {
  return typeof v === 'string' && /^[a-z0-9_-]{1,60}$/i.test(v)
}

/** The artist's slug from a track's page (`/artist/track` → `artist`). */
export function artistSlugOf(url: string): string {
  const match = /^https:\/\/soundcloud\.com\/([^/?#]+)\//.exec(url)
  return match && isArtistSlug(match[1]) ? match[1] : ''
}

/**
 * Whether a play counts as skipped: heard for under 30 seconds, or under a third of a track
 * shorter than 90 seconds.
 */
export function wasSkipped(heard: number, duration: number): boolean {
  if (duration > 0 && duration < 90) return heard < duration / 3
  return heard < 30
}

/**
 * Follows the now-playing readings and says when a play has ended, so it can be recorded. A
 * play ends when another track starts (or nothing is loaded); it is recorded only if it was
 * heard at all, so tracks flicked past in under three seconds leave no trace.
 */
export type PlayTracker = { current: (Play & { lastElapsed: number }) | null }

export function trackReading(
  tracker: PlayTracker,
  reading: (TrackRef & { elapsed: number; duration: number; playing: boolean }) | null,
  now: number
): Play | null {
  const current = tracker.current
  const same = current && reading && current.url === reading.url
  if (same) {
    if (reading.playing && reading.elapsed >= current.lastElapsed) {
      // Forward steps while playing are what was heard; a seek back adds nothing twice.
      const step = reading.elapsed - current.lastElapsed
      if (step <= 5) current.heard += step
    }
    current.lastElapsed = reading.elapsed
    if (reading.duration > 0) current.duration = reading.duration
    return null
  }
  let ended: Play | null = null
  if (current && current.heard >= 3) {
    const { lastElapsed: _ignored, ...play } = current
    ended = { ...play, skipped: wasSkipped(play.heard, play.duration) }
  }
  tracker.current =
    reading && isTrackUrl(reading.url)
      ? {
          url: reading.url,
          title: reading.title,
          artist: reading.artist,
          artwork: reading.artwork,
          at: now,
          heard: 0,
          duration: reading.duration,
          skipped: false,
          lastElapsed: reading.elapsed
        }
      : null
  return ended
}

// ── Stats and Wrapped ────────────────────────────────────────────────────────────────────

export type Count = {
  key: string
  label: string
  artwork: string
  count: number
  seconds: number
}

export type ListeningStats = {
  plays: number
  seconds: number
  artists: number
  tracks: number
  /** The last 7 days, oldest first: seconds heard each day. */
  week: { day: string; seconds: number }[]
  topArtists: Count[]
  topTracks: Count[]
  /** Plays by hour of the day, 0 to 23. */
  hours: number[]
  /** Unique artists, most recently heard first. */
  recentArtists: { name: string; slug: string; artwork: string }[]
  /** Tracks left early at least twice, most skipped first. */
  oftenSkipped: Count[]
}

const DAY = 86_400_000

function localDay(ms: number): string {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function top(map: Map<string, Count>, limit: number): Count[] {
  return [...map.values()]
    .sort(
      (a, b) => b.count - a.count || b.seconds - a.seconds || a.label.localeCompare(b.label)
    )
    .slice(0, limit)
}

/** Stats over the plays since `since` (ms); 0 for all time. */
export function listeningStats(plays: readonly Play[], now: number, since = 0): ListeningStats {
  const within = plays.filter((p) => p.at >= since)
  const artists = new Map<string, Count>()
  const tracks = new Map<string, Count>()
  const skips = new Map<string, Count>()
  const hours = Array.from({ length: 24 }, () => 0)
  let seconds = 0
  for (const p of within) {
    seconds += p.heard
    hours[new Date(p.at).getHours()]! += 1
    const artistKey = p.artist.toLowerCase() || artistSlugOf(p.url)
    const a = artists.get(artistKey) ?? {
      key: artistKey,
      label: p.artist || artistSlugOf(p.url),
      artwork: p.artwork,
      count: 0,
      seconds: 0
    }
    a.count += 1
    a.seconds += p.heard
    artists.set(artistKey, a)
    const t = tracks.get(p.url) ?? {
      key: p.url,
      label: p.title,
      artwork: p.artwork,
      count: 0,
      seconds: 0
    }
    t.count += 1
    t.seconds += p.heard
    tracks.set(p.url, t)
    if (p.skipped) {
      const s = skips.get(p.url) ?? { ...t, count: 0, seconds: 0 }
      s.count += 1
      skips.set(p.url, s)
    }
  }
  const week: { day: string; seconds: number }[] = []
  for (let i = 6; i >= 0; i--) {
    const day = localDay(now - i * DAY)
    week.push({
      day,
      seconds: plays.filter((p) => localDay(p.at) === day).reduce((sum, p) => sum + p.heard, 0)
    })
  }
  const recent: ListeningStats['recentArtists'] = []
  const seen = new Set<string>()
  for (let i = plays.length - 1; i >= 0 && recent.length < 8; i--) {
    const p = plays[i]!
    const slug = artistSlugOf(p.url)
    if (!slug || seen.has(slug)) continue
    seen.add(slug)
    recent.push({ name: p.artist || slug, slug, artwork: p.artwork })
  }
  return {
    plays: within.length,
    seconds,
    artists: artists.size,
    tracks: tracks.size,
    week,
    topArtists: top(artists, 10),
    topTracks: top(tracks, 10),
    hours,
    recentArtists: recent,
    oftenSkipped: top(new Map([...skips].filter(([, c]) => c.count >= 2)), 10)
  }
}

/** "3 h 12 min", "45 min", "under a minute". */
export function durationWords(seconds: number): string {
  const minutes = Math.round(seconds / 60)
  if (minutes < 1) return 'under a minute'
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h === 0) return `${m} min`
  return m === 0 ? `${h} h` : `${h} h ${m} min`
}

// ── Achievements ─────────────────────────────────────────────────────────────────────────

export type Achievement = { id: string; name: string; description: string; icon: string }

/** Every badge. `icon` is a 24-unit line path, drawn like the rest of ReSound's icons. */
export const ACHIEVEMENTS: Achievement[] = [
  {
    id: 'first-steps',
    name: 'First steps',
    description: 'Listen to your first track in ReSound.',
    icon: 'M8 18V6l10 6z'
  },
  {
    id: 'night-owl',
    name: 'Night owl',
    description: '50 tracks after midnight, before 5 in the morning.',
    icon: 'M14 4a8 8 0 1 0 6 13A7 7 0 0 1 14 4z'
  },
  {
    id: 'early-bird',
    name: 'Early bird',
    description: '20 tracks between 5 and 7 in the morning.',
    icon: 'M12 3v3M4.9 6.9 7 9M3 14h3M18 14h3M17 9l2.1-2.1M6 18h12'
  },
  {
    id: 'explorer',
    name: 'Explorer',
    description: 'Tracks from 100 different artists.',
    icon: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15.5 8.5l-2 5-5 2 2-5z'
  },
  {
    id: 'marathon',
    name: 'Marathon',
    description: 'Three hours of music in one day.',
    icon: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2.5 2M10 2h4'
  },
  {
    id: 'loyal',
    name: 'Loyal fan',
    description: '25 plays of one artist.',
    icon: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z'
  },
  {
    id: 'on-repeat',
    name: 'On repeat',
    description: 'One track, 10 times.',
    icon: 'M17 3l3 3-3 3M4 11V9a3 3 0 0 1 3-3h13M7 21l-3-3 3-3M20 13v2a3 3 0 0 1-3 3H4'
  },
  {
    id: 'streak',
    name: 'Every day',
    description: 'Music on seven days in a row.',
    icon: 'M4 7h16M4 7v12h16V7M8 3v4M16 3v4M8 12h2M14 12h2M8 16h2'
  },
  {
    id: 'thousand',
    name: 'A thousand tracks',
    description: '1,000 plays in ReSound.',
    icon: 'M5 20V10M10 20V4M15 20v-7M20 20V8'
  },
  {
    id: 'critic',
    name: 'Critic',
    description: 'Rate 20 tracks.',
    icon: 'M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z'
  },
  {
    id: 'curator',
    name: 'Curator',
    description: 'A folder of 10 tracks.',
    icon: 'M3 7h6l2 2h10v10H3z'
  },
  {
    id: 'note-taker',
    name: 'Note taker',
    description: 'Notes on 5 tracks.',
    icon: 'M5 4h10l4 4v12H5zM9 12h6M9 16h4'
  },
  {
    id: 'return-by-death',
    name: 'Return by Death',
    description: 'Go back to the start the moment a track begins. You know the one.',
    icon: 'M12 21a9 9 0 1 0-9-9M3 12V7M3 12h5M12 7v5l3 2'
  }
]

/** The achievement ids these plays and choices have earned (whether or not already recorded). */
export function earnedAchievements(data: ListeningData): Set<string> {
  const earned = new Set<string>()
  const plays = data.plays
  if (plays.length > 0) earned.add('first-steps')
  if (plays.length >= 1000) earned.add('thousand')
  const hourOf = (p: Play): number => new Date(p.at).getHours()
  if (plays.filter((p) => hourOf(p) < 5).length >= 50) earned.add('night-owl')
  if (plays.filter((p) => hourOf(p) >= 5 && hourOf(p) < 7).length >= 20)
    earned.add('early-bird')
  const artists = new Map<string, number>()
  const tracks = new Map<string, number>()
  const days = new Map<string, number>()
  for (const p of plays) {
    const artist = p.artist.toLowerCase() || artistSlugOf(p.url)
    artists.set(artist, (artists.get(artist) ?? 0) + 1)
    tracks.set(p.url, (tracks.get(p.url) ?? 0) + 1)
    const day = localDay(p.at)
    days.set(day, (days.get(day) ?? 0) + p.heard)
  }
  if (artists.size >= 100) earned.add('explorer')
  if ([...artists.values()].some((n) => n >= 25)) earned.add('loyal')
  if ([...tracks.values()].some((n) => n >= 10)) earned.add('on-repeat')
  if ([...days.values()].some((s) => s >= 3 * 3600)) earned.add('marathon')
  // Seven calendar days in a row, each with something heard.
  const sorted = [...days.keys()].sort()
  let run = 0
  let previous = ''
  for (const day of sorted) {
    const expected = previous ? localDay(new Date(`${previous}T12:00:00`).getTime() + DAY) : ''
    run = day === expected ? run + 1 : 1
    previous = day
    if (run >= 7) earned.add('streak')
  }
  if (Object.keys(data.ratings).length >= 20) earned.add('critic')
  if (data.folders.some((f) => f.tracks.length >= 10)) earned.add('curator')
  if (Object.keys(data.notes).length >= 5) earned.add('note-taker')
  if (data.deaths > 0) earned.add('return-by-death')
  return earned
}

/** Ids just earned: in `earnedAchievements` but not yet in `data.earned`. */
export function newAchievements(data: ListeningData): string[] {
  return [...earnedAchievements(data)].filter((id) => !(id in data.earned))
}

// ── What the screens are sent ────────────────────────────────────────────────────────────

export type ListeningView = {
  stats: ListeningStats
  /** Stats for the last 30 days, and the year so far (Wrapped). */
  month: ListeningStats
  year: ListeningStats
  /** The last 200 plays, newest first. */
  history: Play[]
  ratings: Record<string, number>
  notes: Record<string, string>
  folders: Folder[]
  pins: Pin[]
  hidden: HiddenArtist[]
  earned: Record<string, number>
  /** Rated or noted tracks, with their details from the plays (newest first). */
  tracks: Record<string, TrackRef>
}

export function listeningView(data: ListeningData, now: number): ListeningView {
  const tracks: Record<string, TrackRef> = {}
  for (const p of data.plays)
    tracks[p.url] = { url: p.url, title: p.title, artist: p.artist, artwork: p.artwork }
  for (const f of data.folders) for (const t of f.tracks) tracks[t.url] ??= t
  const wanted = new Set([...Object.keys(data.ratings), ...Object.keys(data.notes)])
  const yearStart = new Date(new Date(now).getFullYear(), 0, 1).getTime()
  return {
    stats: listeningStats(data.plays, now),
    month: listeningStats(data.plays, now, now - 30 * DAY),
    year: listeningStats(data.plays, now, yearStart),
    history: data.plays.slice(-200).reverse(),
    ratings: data.ratings,
    notes: data.notes,
    folders: data.folders,
    pins: data.pins,
    hidden: data.hidden,
    earned: data.earned,
    tracks: Object.fromEntries([...wanted].filter((u) => tracks[u]).map((u) => [u, tracks[u]!]))
  }
}

// ── Changes the screens may ask for ──────────────────────────────────────────────────────

export type ListeningAction =
  | { kind: 'rate'; url: string; stars: number }
  | { kind: 'note'; url: string; text: string }
  | { kind: 'folder-create'; name: string }
  | { kind: 'folder-rename'; id: string; name: string }
  | { kind: 'folder-delete'; id: string }
  | { kind: 'folder-add-current'; id: string }
  | { kind: 'folder-remove'; id: string; url: string }
  | { kind: 'pin-current' }
  | { kind: 'pin-remove'; url: string }
  | { kind: 'hide-current-artist' }
  | { kind: 'unhide'; slug: string }
  | { kind: 'clear-history' }

/** A request from a view, shaped, or null. Every string is checked here, never trusted. */
export function readListeningAction(v: unknown): ListeningAction | null {
  if (!isRecord(v) || typeof v.kind !== 'string') return null
  const id = (x: unknown): x is string => typeof x === 'string' && /^[a-z0-9-]{1,40}$/.test(x)
  const name = str(v.name, 60).trim()
  switch (v.kind) {
    case 'rate':
      return isTrackUrl(v.url) &&
        Number.isInteger(v.stars) &&
        (v.stars as number) >= 0 &&
        (v.stars as number) <= 5
        ? { kind: 'rate', url: v.url, stars: v.stars as number }
        : null
    case 'note':
      return isTrackUrl(v.url) && typeof v.text === 'string'
        ? { kind: 'note', url: v.url, text: v.text.slice(0, MAX_NOTE) }
        : null
    case 'folder-create':
      return name ? { kind: 'folder-create', name } : null
    case 'folder-rename':
      return id(v.id) && name ? { kind: 'folder-rename', id: v.id, name } : null
    case 'folder-delete':
      return id(v.id) ? { kind: 'folder-delete', id: v.id } : null
    case 'folder-add-current':
      return id(v.id) ? { kind: 'folder-add-current', id: v.id } : null
    case 'folder-remove':
      return id(v.id) && isTrackUrl(v.url)
        ? { kind: 'folder-remove', id: v.id, url: v.url }
        : null
    case 'pin-current':
      return { kind: 'pin-current' }
    case 'pin-remove':
      return isSoundCloudPage(v.url) ? { kind: 'pin-remove', url: v.url } : null
    case 'hide-current-artist':
      return { kind: 'hide-current-artist' }
    case 'unhide':
      return isArtistSlug(v.slug) ? { kind: 'unhide', slug: v.slug } : null
    case 'clear-history':
      return { kind: 'clear-history' }
    default:
      return null
  }
}

/** A folder id from its name: `Gym mix` → `gym-mix`, made unique against the others. */
export function folderId(name: string, taken: readonly string[]): string {
  const base =
    name
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 30) || 'folder'
  let id = base
  for (let n = 2; taken.includes(id); n++) id = `${base}-${n}`
  return id
}

/**
 * Apply a change. `current` is what plays now (for "add the current track"), `page` the page
 * open now (for pins). Answers the new data; the old is never changed.
 */
export function applyListeningAction(
  data: ListeningData,
  action: ListeningAction,
  context: { current: TrackRef | null; page: Pin | null }
): ListeningData {
  const next: ListeningData = {
    ...data,
    ratings: { ...data.ratings },
    notes: { ...data.notes },
    folders: data.folders.map((f) => ({ ...f, tracks: [...f.tracks] })),
    pins: [...data.pins],
    hidden: [...data.hidden]
  }
  switch (action.kind) {
    case 'rate':
      if (action.stars === 0) delete next.ratings[action.url]
      else next.ratings[action.url] = action.stars
      break
    case 'note': {
      const text = action.text.trim()
      if (text) next.notes[action.url] = text
      else delete next.notes[action.url]
      break
    }
    case 'folder-create':
      if (next.folders.length < MAX_FOLDERS)
        next.folders.push({
          id: folderId(
            action.name,
            next.folders.map((f) => f.id)
          ),
          name: action.name,
          tracks: []
        })
      break
    case 'folder-rename':
      for (const f of next.folders) if (f.id === action.id) f.name = action.name
      break
    case 'folder-delete':
      next.folders = next.folders.filter((f) => f.id !== action.id)
      break
    case 'folder-add-current': {
      const folder = next.folders.find((f) => f.id === action.id)
      const track = context.current
      if (
        folder &&
        track &&
        isTrackUrl(track.url) &&
        !folder.tracks.some((t) => t.url === track.url) &&
        folder.tracks.length < MAX_FOLDER_TRACKS
      )
        folder.tracks.push(track)
      break
    }
    case 'folder-remove':
      for (const f of next.folders)
        if (f.id === action.id) f.tracks = f.tracks.filter((t) => t.url !== action.url)
      break
    case 'pin-current': {
      const page = context.page
      if (page && isSoundCloudPage(page.url) && !next.pins.some((p) => p.url === page.url))
        next.pins = [...next.pins, page].slice(-MAX_PINS)
      break
    }
    case 'pin-remove':
      next.pins = next.pins.filter((p) => p.url !== action.url)
      break
    case 'hide-current-artist': {
      const track = context.current
      const slug = track ? artistSlugOf(track.url) : ''
      if (slug && !next.hidden.some((h) => h.slug === slug) && next.hidden.length < MAX_HIDDEN)
        next.hidden.push({ slug, name: track?.artist || slug })
      break
    }
    case 'unhide':
      next.hidden = next.hidden.filter((h) => h.slug !== action.slug)
      break
    case 'clear-history':
      next.plays = []
      break
  }
  return next
}

/**
 * The page CSS that hides the listed artists' tracks wherever SoundCloud lists them: any list
 * item or tile that links to the artist's profile. CSS only (CLAUDE.md §7); slugs are checked.
 */
export function hiddenArtistsCss(hidden: readonly HiddenArtist[]): string {
  const slugs = hidden.map((h) => h.slug).filter(isArtistSlug)
  if (slugs.length === 0) return ''
  const items = [
    '.soundList__item',
    '.trackList__item',
    '.systemPlaylistTrackList__item',
    '.lazyLoadingList__list > li',
    '.badgeList__item',
    '.sc-list-nostyle > li'
  ]
  const selectors = slugs.flatMap((slug) =>
    items.map((item) => `${item}:has(a[href="/${slug}"], a[href^="/${slug}/"])`)
  )
  return `/* Hidden artists (Your listening) */\n${selectors.join(',\n')} { display: none !important; }`
}

/**
 * A folder's cover: up to four of its tracks' artwork, for a 2×2 mosaic (or one cover alone).
 * Distinct covers first, so a folder of one album still shows something.
 */
export function folderMosaic(folder: Folder): string[] {
  const covers = [...new Set(folder.tracks.map((t) => t.artwork).filter(Boolean))]
  return covers.length >= 4 ? covers.slice(0, 4) : covers.slice(0, 1)
}
