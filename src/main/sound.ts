import { execFile, spawn, type ChildProcess } from 'node:child_process'
import { join } from 'node:path'
import { app } from 'electron'
import { dipAudio, setAudioFilters, setAudioShape } from './audio'
import { onNowPlayingChange } from './now-playing'
import { sleepTimerFiresAt } from './sleep-timer'
import { readRecord, writeJson } from './json-file'
import { eqPresetFilters, isNight, readOutputPresets, sleepFadeLevel } from '@shared/sound'
import type { Settings } from '@shared/settings-schema'

/*
 * Settings → Sound: an equaliser preset, loudness levelling, soft fades between tracks, a quieter
 * night and the sleep timer's fade. All of it is the audio engine's (main/audio.ts, CLAUDE.md
 * §21), which runs only while one of them asks for something: with every one off, nothing here
 * costs anything.
 */

/** The owner of the preset's filters in the engine, sorted after every plugin's. */
const EQ_OWNER = '~resound-eq'
const TICK_MS = 1_000

type Options = {
  /** Store the preset for the output now in use (Remember the preset for each output). */
  setPreset: (preset: string) => void
}

let current: Settings | null = null
let options: Options | null = null
let tickTimer: ReturnType<typeof setTimeout> | null = null
let lastTrack = ''
let sink = ''
let watcher: ChildProcess | null = null

function presetsFile(): string {
  return join(app.getPath('userData'), 'output-presets.json')
}

export function startSound(next: Options): void {
  options = next
  onNowPlayingChange((np) => {
    const track = np?.url ?? ''
    if (track && lastTrack && track !== lastTrack && current?.['sound.softFades']) dipAudio()
    if (track) lastTrack = track
  })
}

/** Follow the settings: called from applyLiveSettings. */
export function applySound(settings: Settings): void {
  const old = current
  current = settings
  setAudioFilters(EQ_OWNER, eqPresetFilters(settings['sound.eqPreset']))
  if (
    settings['sound.perOutput'] &&
    sink &&
    old?.['sound.eqPreset'] !== settings['sound.eqPreset']
  ) {
    const stored = readOutputPresets(readRecord(presetsFile()))
    stored[sink] = settings['sound.eqPreset']
    writeJson(presetsFile(), stored)
  }
  if (settings['sound.perOutput']) watchOutputs()
  else stopWatchingOutputs()
  tick()
}

/**
 * Night volume and the sleep fade, once a second while either could apply: both change slowly,
 * and the engine glides to each new level.
 */
function tick(): void {
  if (tickTimer) clearTimeout(tickTimer)
  tickTimer = null
  const settings = current
  if (!settings) return
  let gain = 1
  if (settings['sound.nightVolume']) {
    const hour = new Date().getHours()
    if (
      isNight(hour, Number(settings['sound.nightFrom']), Number(settings['sound.nightUntil']))
    )
      gain = settings['sound.nightLevel'] / 100
  }
  const firesAt = sleepTimerFiresAt()
  if (settings['sound.sleepFade'] && firesAt !== null) {
    gain *= sleepFadeLevel(firesAt - Date.now())
  }
  setAudioShape({ levelling: settings['sound.levelling'], gain })
  if (settings['sound.nightVolume'] || (settings['sound.sleepFade'] && firesAt !== null)) {
    // Each minute is enough for the night; the fade needs every second of its last minute.
    const soon = firesAt !== null && firesAt - Date.now() < 65_000
    tickTimer = setTimeout(tick, soon ? TICK_MS : 30_000)
  }
}

/** The sleep timer was set or fired: look again now rather than at the next tick. */
export function soundSleepChanged(): void {
  tick()
}

/** The system's default output, by name (PulseAudio or PipeWire's pulse server). */
function defaultSink(): Promise<string> {
  return new Promise((resolve) => {
    execFile('pactl', ['get-default-sink'], { timeout: 3000 }, (error, stdout) => {
      resolve(error ? '' : stdout.trim())
    })
  })
}

async function outputChanged(): Promise<void> {
  const next = await defaultSink()
  if (!next || next === sink) return
  sink = next
  const stored = readOutputPresets(readRecord(presetsFile()))[next]
  if (stored && current && stored !== current['sound.eqPreset']) options?.setPreset(stored)
}

/** `pactl subscribe` says when the server's default output changes: no polling. */
function watchOutputs(): void {
  if (watcher || process.platform !== 'linux') return
  void outputChanged()
  try {
    watcher = spawn('pactl', ['subscribe'], { stdio: ['ignore', 'pipe', 'ignore'] })
  } catch {
    watcher = null
    return
  }
  watcher.on('error', () => {
    watcher = null
  })
  watcher.stdout?.setEncoding('utf8')
  watcher.stdout?.on('data', (chunk: string) => {
    if (chunk.includes('on server') || chunk.includes('on sink #')) void outputChanged()
  })
}

function stopWatchingOutputs(): void {
  watcher?.kill()
  watcher = null
}

export function stopSound(): void {
  stopWatchingOutputs()
  if (tickTimer) clearTimeout(tickTimer)
  tickTimer = null
}
