import { describe, expect, it } from 'vitest'
import {
  ACHIEVEMENTS,
  applyListeningAction,
  earnedAchievements,
  emptyListening,
  folderMosaic,
  hiddenArtistsCss,
  listeningStats,
  readListening,
  readListeningAction,
  trackReading,
  wasSkipped,
  type Play,
  type PlayTracker
} from '@shared/listening'

const TRACK = 'https://soundcloud.com/artist-a/song-one'
const art = 'https://i1.sndcdn.com/artworks-abc-t500x500.jpg'

function play(over: Partial<Play> = {}): Play {
  return {
    url: TRACK,
    title: 'Song one',
    artist: 'Artist A',
    artwork: art,
    at: new Date(2026, 11, 14, 15).getTime(),
    heard: 200,
    duration: 210,
    skipped: false,
    ...over
  }
}

describe('recording plays', () => {
  const reading = (url: string, elapsed: number, playing = true) => ({
    url,
    title: 't',
    artist: 'a',
    artwork: '',
    elapsed,
    duration: 200,
    playing
  })

  it('counts forward steps while playing, and records the play when the next starts', () => {
    const tracker: PlayTracker = { current: null }
    expect(trackReading(tracker, reading(TRACK, 0), 1000)).toBeNull()
    for (let s = 1; s <= 40; s++) trackReading(tracker, reading(TRACK, s), 1000 + s)
    const ended = trackReading(tracker, reading('https://soundcloud.com/b/c', 0), 2000)
    expect(ended?.heard).toBe(40)
    expect(ended?.skipped).toBe(false)
    expect(ended?.at).toBe(1000)
  })

  it('does not count paused time, seeks forward or seeks back', () => {
    const tracker: PlayTracker = { current: null }
    trackReading(tracker, reading(TRACK, 0), 0)
    trackReading(tracker, reading(TRACK, 5), 0)
    trackReading(tracker, reading(TRACK, 9, false), 0)
    trackReading(tracker, reading(TRACK, 120), 0)
    trackReading(tracker, reading(TRACK, 10), 0)
    const ended = trackReading(tracker, null, 0)
    expect(ended?.heard).toBe(5)
    expect(ended?.skipped).toBe(true)
  })

  it('leaves no trace for a track flicked past', () => {
    const tracker: PlayTracker = { current: null }
    trackReading(tracker, reading(TRACK, 0), 0)
    trackReading(tracker, reading(TRACK, 2), 0)
    expect(trackReading(tracker, null, 0)).toBeNull()
  })

  it('calls short listens skips', () => {
    expect(wasSkipped(20, 200)).toBe(true)
    expect(wasSkipped(40, 200)).toBe(false)
    expect(wasSkipped(15, 60)).toBe(true)
    expect(wasSkipped(25, 60)).toBe(false)
  })
})

describe('reading the file', () => {
  it('drops anything that is not SoundCloud or not well formed', () => {
    const data = readListening({
      plays: [play(), { ...play(), url: 'https://evil.example/a/b' }, 'junk'],
      ratings: { [TRACK]: 4, 'https://soundcloud.com/x/y': 9 },
      notes: { [TRACK]: '  gym  ', 'javascript:alert(1)': 'x' },
      pins: [
        { url: 'https://soundcloud.com/discover', title: 'Discover' },
        { url: 'file:///etc' }
      ],
      hidden: [
        { slug: 'ok-slug', name: 'Ok' },
        { slug: '"]{} body{', name: 'bad' }
      ],
      earned: { 'night-owl': 5, made: 1 },
      plays_extra: 1
    })
    expect(data.plays).toHaveLength(1)
    expect(data.ratings).toEqual({ [TRACK]: 4 })
    expect(data.notes).toEqual({ [TRACK]: 'gym' })
    expect(data.pins).toHaveLength(1)
    expect(data.hidden.map((h) => h.slug)).toEqual(['ok-slug'])
    expect(data.earned).toEqual({ 'night-owl': 5 })
  })

  it('keeps artwork only from SoundCloud’s image host', () => {
    const data = readListening({
      plays: [{ ...play(), artwork: 'https://evil.example/x.jpg' }]
    })
    expect(data.plays[0]?.artwork).toBe('')
  })
})

describe('stats', () => {
  it('adds up plays, time, artists and the top lists', () => {
    const now = new Date(2026, 11, 14, 20).getTime()
    const plays = [
      play(),
      play(),
      play({ url: 'https://soundcloud.com/artist-b/x', artist: 'Artist B', title: 'X' })
    ]
    const stats = listeningStats(plays, now)
    expect(stats.plays).toBe(3)
    expect(stats.seconds).toBe(600)
    expect(stats.artists).toBe(2)
    expect(stats.topArtists[0]?.label).toBe('Artist A')
    expect(stats.topTracks[0]?.count).toBe(2)
    expect(stats.week.at(-1)?.seconds).toBe(600)
    expect(stats.recentArtists.map((a) => a.slug)).toEqual(['artist-b', 'artist-a'])
  })

  it('lists tracks skipped twice or more', () => {
    const stats = listeningStats([play({ skipped: true }), play({ skipped: true })], Date.now())
    expect(stats.oftenSkipped[0]?.count).toBe(2)
  })
})

describe('achievements', () => {
  it('earns the first, the night owl and Return by Death', () => {
    const data = emptyListening()
    expect(earnedAchievements(data).size).toBe(0)
    data.plays = Array.from({ length: 50 }, (_, i) =>
      play({ at: new Date(2026, 11, 1 + (i % 20), 2).getTime() })
    )
    data.deaths = 1
    const earned = earnedAchievements(data)
    expect(earned.has('first-steps')).toBe(true)
    expect(earned.has('night-owl')).toBe(true)
    expect(earned.has('return-by-death')).toBe(true)
    expect(earned.has('on-repeat')).toBe(true)
    expect(earned.has('streak')).toBe(true)
  })

  it('all have a name, a description and an icon', () => {
    for (const a of ACHIEVEMENTS) {
      expect(a.name && a.description && a.icon).toBeTruthy()
    }
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length)
  })
})

describe('changes', () => {
  const context = {
    current: { url: TRACK, title: 'Song one', artist: 'Artist A', artwork: art },
    page: { url: 'https://soundcloud.com/you/sets/mix', title: 'Mix' }
  }

  it('rates, notes, files and pins without touching the old data', () => {
    const before = emptyListening()
    let data = applyListeningAction(before, { kind: 'rate', url: TRACK, stars: 5 }, context)
    data = applyListeningAction(
      data,
      { kind: 'note', url: TRACK, text: ' for the gym ' },
      context
    )
    data = applyListeningAction(data, { kind: 'folder-create', name: 'Gym mix' }, context)
    data = applyListeningAction(data, { kind: 'folder-add-current', id: 'gym-mix' }, context)
    data = applyListeningAction(data, { kind: 'folder-add-current', id: 'gym-mix' }, context)
    data = applyListeningAction(data, { kind: 'pin-current' }, context)
    data = applyListeningAction(data, { kind: 'hide-current-artist' }, context)
    expect(data.ratings[TRACK]).toBe(5)
    expect(data.notes[TRACK]).toBe('for the gym')
    expect(data.folders[0]?.tracks).toHaveLength(1)
    expect(data.pins[0]?.title).toBe('Mix')
    expect(data.hidden[0]?.slug).toBe('artist-a')
    expect(before.ratings).toEqual({})
    data = applyListeningAction(data, { kind: 'rate', url: TRACK, stars: 0 }, context)
    expect(data.ratings[TRACK]).toBeUndefined()
  })

  it('makes folder ids unique', () => {
    let data = emptyListening()
    data = applyListeningAction(data, { kind: 'folder-create', name: 'Mix' }, context)
    data = applyListeningAction(data, { kind: 'folder-create', name: 'Mix' }, context)
    expect(data.folders.map((f) => f.id)).toEqual(['mix', 'mix-2'])
  })

  it('refuses malformed requests', () => {
    expect(readListeningAction({ kind: 'rate', url: TRACK, stars: 7 })).toBeNull()
    expect(readListeningAction({ kind: 'rate', url: 'https://x.com/a/b', stars: 3 })).toBeNull()
    expect(readListeningAction({ kind: 'folder-delete', id: '../x' })).toBeNull()
    expect(readListeningAction({ kind: 'nope' })).toBeNull()
    expect(readListeningAction({ kind: 'pin-current' })).toEqual({ kind: 'pin-current' })
  })
})

describe('page CSS and covers', () => {
  it('hides an artist’s items by their profile link', () => {
    const css = hiddenArtistsCss([{ slug: 'artist-a', name: 'A' }])
    expect(css).toContain('a[href="/artist-a"]')
    expect(css).toContain('display: none')
    expect(hiddenArtistsCss([])).toBe('')
  })

  it('makes a mosaic of four covers, or shows one', () => {
    const folder = {
      id: 'f',
      name: 'F',
      tracks: [1, 2, 3, 4, 5].map((n) => ({
        ...play(),
        url: `${TRACK}${n}`,
        artwork: `${art}${n}`
      }))
    }
    expect(folderMosaic(folder)).toHaveLength(4)
    expect(folderMosaic({ ...folder, tracks: folder.tracks.slice(0, 2) })).toHaveLength(1)
  })
})
