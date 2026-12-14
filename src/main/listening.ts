import { join } from 'node:path'
import { app } from 'electron'
import { readJson, writeJson } from './json-file'
import { onNowPlayingChange, getNowPlaying } from './now-playing'
import {
  ACHIEVEMENTS,
  MAX_PLAYS,
  applyListeningAction,
  emptyListening,
  listeningView,
  newAchievements,
  readListening,
  trackReading,
  type Achievement,
  type ListeningAction,
  type ListeningData,
  type ListeningView,
  type Pin,
  type PlayTracker,
  type TrackRef
} from '@shared/listening'

/*
 * Your listening (shared/listening.ts): every play, ratings, notes, folders, pins, hidden artists
 * and achievements, in `<userData>/listening.json`. Never sent anywhere. Read once, written at
 * most every 5 seconds after a change, and once more as the app quits.
 */

let data: ListeningData | null = null
const tracker: PlayTracker = { current: null }
let saveTimer: ReturnType<typeof setTimeout> | null = null
const listeners = new Set<() => void>()
const earnedListeners = new Set<(achievement: Achievement) => void>()
let pageOf: () => Pin | null = () => null
let started = false

function file(): string {
  return join(app.getPath('userData'), 'listening.json')
}

function load(): ListeningData {
  data ??= readListening(readJson(file()))
  return data
}

function save(): void {
  if (saveTimer) return
  saveTimer = setTimeout(flushListening, 5000)
}

/** Write now (on quit). */
export function flushListening(): void {
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = null
  if (data) {
    try {
      writeJson(file(), data)
    } catch (error) {
      console.error('[listening] could not save', error)
    }
  }
}

function changed(next: ListeningData): void {
  data = next
  // Achievements earned by this change: recorded, then announced once each.
  const fresh = newAchievements(next)
  if (fresh.length > 0) {
    const now = Date.now()
    data = {
      ...next,
      earned: { ...next.earned, ...Object.fromEntries(fresh.map((id) => [id, now])) }
    }
    for (const id of fresh) {
      const achievement = ACHIEVEMENTS.find((a) => a.id === id)
      if (achievement) for (const listener of earnedListeners) listener(achievement)
    }
  }
  save()
  for (const listener of listeners) listener()
}

let keepHistory: () => boolean = () => true

/** Once, at startup. `page` says which SoundCloud page is open, for "Pin this page". */
export function startListening(page: () => Pin | null, keep: () => boolean = () => true): void {
  pageOf = page
  keepHistory = keep
  if (started) return
  started = true
  load()
  onNowPlayingChange((np) => {
    const ended = trackReading(
      tracker,
      np && {
        url: np.url,
        title: np.title,
        artist: np.artist,
        artwork: np.artwork,
        elapsed: np.elapsed,
        duration: np.duration,
        playing: np.playing
      },
      Date.now()
    )
    if (ended && keepHistory()) {
      const current = load()
      changed({ ...current, plays: [...current.plays, ended].slice(-MAX_PLAYS) })
    }
  })
}

export function onListeningChange(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function onAchievement(listener: (achievement: Achievement) => void): () => void {
  earnedListeners.add(listener)
  return () => earnedListeners.delete(listener)
}

export function getListeningView(): ListeningView {
  return listeningView(load(), Date.now())
}

export function getListeningData(): ListeningData {
  return load()
}

/** What plays now, as a track to file. */
export function currentTrack(): TrackRef | null {
  const np = getNowPlaying()
  return np && np.url
    ? { url: np.url, title: np.title, artist: np.artist, artwork: np.artwork }
    : null
}

export function applyListening(action: ListeningAction): void {
  changed(applyListeningAction(load(), action, { current: currentTrack(), page: pageOf() }))
}

/** The "Return by Death" easter egg was triggered. */
export function noteReturnByDeath(): void {
  const current = load()
  changed({ ...current, deaths: current.deaths + 1 })
}

/** For tests: forget everything held in memory. */
export function resetListeningForTests(): void {
  data = emptyListening()
  tracker.current = null
}
