import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  app,
  components,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  nativeTheme,
  Notification,
  clipboard,
  powerMonitor
} from 'electron'
import type { WebContentsView } from 'electron'
import {
  acceptLanguages,
  buildUserAgent,
  leaksAppIdentity,
  pageLanguages
} from '@shared/identity'
import type { Identity } from '@shared/identity'
import { isDev } from './env'
import { CH, isPillAction } from '@shared/ipc'
import type { PillAction } from '@shared/ipc'
import {
  createShell,
  loadSoundCloud,
  toggleSettings,
  closeSettings,
  setContentAppearance,
  setPageTheme,
  setContentCover,
  setContentPicture,
  toggleLyrics,
  closeLyrics,
  openShowcase,
  closeShowcase,
  setVisualStrip,
  setTrackLoaded,
  setAudioStopped,
  setVisualViewAvailable,
  setVisualBackdropWanted,
  stepBackdropPreset,
  likeBackdropPreset,
  toggleVisualView,
  closeVisualView,
  rendererUrl,
  sendFrameCss,
  openOnboarding,
  closeOnboarding,
  coverWithCurtain,
  playCurtain,
  clearCurtain,
  setPageZoom,
  togglePalette,
  closePalette
} from './window'
import {
  showPill,
  hidePill,
  destroyPill,
  pillView,
  pillVisible,
  pillWindow,
  setPillSize,
  stretchPill,
  setPillIdleHidden,
  setPillHover,
  setPillPlacement
} from './pill'
import { artworkAccent, noteArtwork } from './artwork-accent'
import { desktopAccent, startDesktopAccent, stopDesktopAccent } from './desktop-accent'
import { frameCss, lookChromeCss, lookExtrasPageCss, lookPageCss, readLook } from '@shared/look'
import {
  applyListening,
  flushListening,
  getListeningData,
  getListeningView,
  noteReturnByDeath,
  onAchievement,
  onListeningChange,
  startListening
} from './listening'
import { hiddenArtistsCss, readListeningAction } from '@shared/listening'
import { applySound, soundSleepChanged, startSound, stopSound } from './sound'
import { moodLevel } from '@shared/sound'
import {
  linkAtTime,
  PAGE_URLS,
  readPaletteRun,
  readSetCommand,
  sameVibeUrl,
  searchUrl
} from '@shared/palette'
import { LOOK_PRESETS, presetValues } from '@shared/look-presets'
import { lookForHour } from '@shared/look-extras'
import { chooseCustomIcon, customIconDataUrl } from './custom-icon'
import { exportLook, importLook } from '@shared/look-share'
import { writeDesktopColours } from './desktop-colours'
import { setStartAtLogin } from './autostart'
import { doNotDisturb } from './dnd'
import { batterySaved } from '@shared/battery'
import { recordOnboardingFinished, shouldOnboard } from './onboarding'
import {
  attachAudioEngine,
  detachAudioEngine,
  handleAudioReport,
  handleVisualFrame,
  isAudioView,
  onAudioStatusChange,
  onVisualFrame,
  setAudioMood,
  startAudioEngine
} from './audio'
import {
  forgetVisualPlaces,
  getVisualizer,
  onVisualizerChange,
  setVisualViewLook
} from './visualizer'
import { readAudioReport } from '@shared/audio'
import { LOOKS_FOR, readPresetName, readVisualFrame } from '@shared/visualizer'
import { getLikes, onLikesChange } from './milkdrop-likes'
import {
  getLyricsState,
  noticeNowPlaying,
  nudgeLyrics,
  onLyricsChange,
  retryLyrics,
  setLyricsWanted
} from './lyrics'
import { choosePicture, pictureDataUri, pictureThumbnail } from './background'
import { setChromeTheme } from './chrome-theme'
import type { BackgroundOptions } from './content-css'
import { glassHeaderCss } from './content-css'
import { glassAvailable } from './window-glass'
import { glassTint } from '@shared/glass'
import type { GlassStatus } from '@shared/glass'
import { backgroundSource, chromeCssFor } from '@shared/themes'
import type { ThemeSummary } from '@shared/themes'
import {
  attachPageStatus,
  noticeSlowStart,
  runPageStatusAction,
  showPageStatus
} from './page-status'
import {
  describeComponentsError,
  hidesPage,
  installedWidevineVersion,
  isPageStatusAction
} from '@shared/page-status'
import type { PageStatus } from '@shared/page-status'
import { createTray, refreshTray } from './tray'
import { sidebarUrl } from '@shared/sidebar'
import { setSleepTimer, startSleepTimer } from './sleep-timer'
import {
  capsuleChromeCss,
  capsuleColours,
  capsuleCss,
  hexToRgb,
  isCapsuleTheme
} from '@shared/capsule'
import type { CapsuleOptions } from '@shared/capsule'
import { rememberLastPage, startUrl } from './start-page'
import { moveFocusFrom } from './focus-cycle'
import {
  applyShortcuts,
  onShortcutStatusChange,
  refreshShortcuts,
  setRecording,
  shortcutStatus,
  startShortcuts
} from './shortcuts'
import type { ShortcutAction } from './shortcuts'
import { changeVolume, playbackAvailability, pressPlayback, startPlayback } from './playback'
import { isShowcasePlayback, isShowcaseVolume } from '@shared/showcase'
import { nextZoom } from '@shared/shortcuts'
import type { ShortcutStatus } from '@shared/shortcuts'
import { watchSignOutLoop } from './sign-out-loop'
import {
  attachContextMenu,
  hideContextMenu,
  runContextMenuAction,
  goToUrlFromMenu
} from './context-menu'
import { isContextMenuAction } from '@shared/context-menu'
import {
  loadBlockerEngine,
  isBlockerAvailable,
  setBlockingEnabled,
  setAudioAdBlocking
} from './blocker'
import type { Shell } from './window'
import { SETTINGS, SETTING_KEYS, isSettingKey } from '@shared/settings-schema'
import type { SettingKey, Settings } from '@shared/settings-schema'
import * as settings from './settings-store'
import {
  copyThemeToUserFolder,
  findTheme,
  listThemes,
  NO_THEME,
  openThemeFile,
  openThemesFolder,
  themeCss,
  watchUserThemes
} from './themes'
import { noteThemeOnPage, themePictures } from './theme-pictures'
import { relaunchAfterQuit } from './relaunch'
import { isSoundCloudUrl, readNowPlaying } from '@shared/now-playing'
import type { NowPlaying } from '@shared/now-playing'
import { getNowPlaying, logTrackLinks, onNowPlayingChange, setNowPlaying } from './now-playing'
import {
  getPresenceStatus,
  onPresenceStatusChange,
  retryPresenceNow,
  setPresenceOptions
} from './presence'
import type { PresenceStatus } from '@shared/presence'
import {
  getUpdateStatus,
  onUpdateStatusChange,
  runUpdateAction,
  setAutoUpdate,
  startUpdater
} from './updater'
import { isUpdateAction } from '@shared/updates'
import type { UpdateStatus } from '@shared/updates'
import {
  listPlugins,
  onPluginsChange,
  openPluginsFolder,
  pluginViews,
  runPluginAction,
  setPluginEnabled,
  setPluginSetting,
  startPlugins
} from './plugins'
import type { BrowserSessionImport, PluginsResult } from '@shared/ipc'
import { ImportProblem, importSignIn } from './cookie-import'

let shell: Shell | null = null
let quitting = false

app.on('before-quit', () => {
  quitting = true
})

/*
 * Safe mode, for an app that opens to a blank or broken window: `--safe-mode` on the command line
 * turns off, for this launch only, the three settings that can do that. Hardware acceleration (the
 * usual cause of a blank window), ad blocking (a filter can break SoundCloud's page) and the theme
 * (a user's theme is CSS that can hide the page, or our own bar). Nothing is written to the
 * settings, and the settings panel says safe mode is on. Plugins still run: each is its own
 * process, and none can touch the window or SoundCloud's page (CLAUDE.md §16).
 */
const SAFE_MODE = process.argv.includes('--safe-mode')
if (SAFE_MODE) {
  console.log('[bsc] safe mode: hardware acceleration, ad blocking and the theme are off')
}

/*
 * ORDER MATTERS IN THIS FILE.
 *
 * The user agent must be set on `app.userAgentFallback` before `whenReady()`, because
 * that is what covers popups, workers and service workers — every context we do not
 * construct ourselves. Setting it later, or only on a header rewrite, is exactly the
 * v0.7.x bug: the sign-in POST carried one browser in its headers and a different one
 * in its body (issue #106).
 */
const USER_AGENT = buildUserAgent(process.versions.chrome, process.platform)

if (leaksAppIdentity(USER_AGENT)) {
  // Fail loudly rather than shipping a client that announces itself.
  throw new Error(`User agent leaks app identity: ${USER_AGENT}`)
}

app.userAgentFallback = USER_AGENT

/*
 * The app's name is also its profile folder, `<appData>/ReSound`: cookies, settings,
 * themes, plugins. It is fixed (decided 2026-10-28), because renaming it signs every user out and
 * loses their settings. It must come before anything resolves `userData` (the settings store, the
 * single-instance lock); index.startup.test.ts pins that order.
 *
 * v0.7.x set no name, so its folder was the package name, `bettersoundcloud`. On Windows, where
 * folder names ignore case, that is this same folder, and upgraders should stay signed in (a step
 * in docs/RELEASE_CHECKLIST.md). On Linux it is a different folder and upgraders start signed out,
 * on purpose: most Linux v0.7.x installs ran PR #103's spoofing, so their old bot-check cookie may
 * carry a bad reputation, and copying it across would also undo the "delete the profile folder"
 * fix that cleared blocks on #97.
 */
app.setName('ReSound')

/*
 * Windows ties a running window to its taskbar pin and Start Menu shortcut by this ID, and the
 * installer stamps those shortcuts with `appId` from electron-builder.yml. Without the same ID
 * here, Electron uses its own default, `electron.app.ReSound` (Electron 43's
 * application_info_win.cc), so Windows treats the pin and the running window as two apps: a
 * second taskbar button, and no owner for jump lists or notifications. It must be set before
 * the first window; index.startup.test.ts keeps it equal to the builder's appId. Dev gets an ID
 * of its own, so a dev window never groups with the installed app's pin. Windows only: the
 * method does not exist elsewhere.
 */
const APP_ID = 'io.github.resound.app'
/** The ID this build runs under, which Windows also names our media session by (main/playback.ts). */
const RUNNING_APP_ID = isDev ? `${APP_ID}.dev` : APP_ID
if (process.platform === 'win32') {
  app.setAppUserModelId(RUNNING_APP_ID)
}

// Printed in dev so the identity is verifiable at a glance without opening DevTools.
// The two lines must agree: whatever Chromium major is reported, the UA must claim the
// same one, and must not mention Electron or ReSound.
if (process.env['ELECTRON_RENDERER_URL']) {
  console.log(`[bsc] chromium ${process.versions.chrome}`)
  console.log(`[bsc] user agent ${USER_AGENT}`)
}

/**
 * The full browser identity every session gets: the user agent above, plus the languages.
 *
 * Built on first use rather than here, because `app.getLocale()` only works after
 * `whenReady()` — and every caller runs after that. Built once, so every view, and every
 * window recreated later, tells websites exactly the same thing.
 */
let identity: Identity | null = null

function browserIdentity(): Identity {
  if (!identity) {
    const languages = pageLanguages(app.getLocale(), app.getPreferredSystemLanguages())
    identity = { userAgent: USER_AGENT, languages, acceptLanguages: acceptLanguages(languages) }
    if (isDev) {
      console.log(
        `[bsc] languages ${languages.join(',')} -> accept-language ${identity.acceptLanguages}`
      )
    }
  }
  return identity
}

/**
 * Dev only: confirm pages really see the language list the header was built from.
 *
 * That list is Electron's, recomputed here by `pageLanguages`. If some platform builds it
 * differently, the header and `navigator.languages` would quietly disagree again — the very
 * mismatch this exists to prevent — so say so loudly. Our own header page is asked, never
 * SoundCloud's, so nothing runs in their page.
 */
function checkPageLanguages(view: WebContentsView, expected: string[]): void {
  view.webContents.once('did-finish-load', () => {
    view.webContents
      .executeJavaScript('navigator.languages')
      .then((seen: unknown) => {
        if (JSON.stringify(seen) === JSON.stringify(expected)) return
        console.warn(
          `[bsc] navigator.languages is ${JSON.stringify(seen)}, but Accept-Language was ` +
            `built from ${JSON.stringify(expected)} — fix pageLanguages in src/shared/identity.ts`
        )
      })
      .catch(() => undefined)
  })
}

// Dev runs from its own profile directory. Without this, a `npm run dev` instance and an
// installed build share one userData path, so they fight over the single-instance lock:
// launching the installed app while dev is running makes it exit instantly and silently,
// which reads as "the packaged build is broken" when nothing is wrong. It also keeps dev
// cookies and settings out of the real profile.
if (process.env['ELECTRON_RENDERER_URL']) {
  app.setPath('userData', join(app.getPath('appData'), 'ReSound (dev)'))
}

/**
 * Whether this profile had no settings yet when this launch began: the first-run welcome's cue
 * (shared/onboarding.ts). Read before anything touches the settings store, which writes the file.
 */
const FIRST_RUN = !existsSync(join(app.getPath('userData'), 'settings.json'))

/** Whether a window opens with the welcome: decided by the first window, false once finished. */
let onboardingDue: boolean | null = null

/** SoundCloud's own sign-in page, where the welcome hands over when asked to (no click on it). */
const SIGN_IN_URL = 'https://soundcloud.com/signin'

/** The welcome finished asking for sign-in before SoundCloud could open: its first page is it. */
let signInNext = false

/**
 * The page ad blocker when the welcome opened: it applies to the next page load (`applies:
 * 'reload'`), so a welcome that changed it reloads SoundCloud as it closes.
 */
let adBlockerAtWelcome = false

/** Open the welcome, remembering what it may need to reload for. */
function showWelcome(target: Shell): void {
  adBlockerAtWelcome = settings.get('advanced.adBlocker')
  openOnboarding(target)
}

/** The page SoundCloud opens on: the startup setting's, or its sign-in once, after the welcome. */
function firstPage(): string {
  if (!signInNext) return startUrl(settings.get('general.startupUrl'))
  signInNext = false
  return SIGN_IN_URL
}

/** Decided once, here, for the whole launch: Chromium cannot change it while running. */
const HARDWARE_ACCELERATION = !SAFE_MODE && settings.get('advanced.hardwareAcceleration')
if (!HARDWARE_ACCELERATION) {
  app.disableHardwareAcceleration()
}

/**
 * The settings that only apply on restart, as this launch read them (not as safe mode bent
 * them), so Settings can offer "Restart now" beside one that has changed since.
 */
const SETTINGS_AT_LAUNCH = Object.fromEntries(
  SETTING_KEYS.filter((key) => {
    const def = SETTINGS[key]
    return 'applies' in def && def.applies === 'restart'
  }).map((key) => [key, settings.get(key)])
) as Partial<Settings>

/**
 * Widevine, the DRM module SoundCloud's protected tracks need. Castlabs' Electron downloads it
 * on first launch, and it must be registered before SoundCloud's page makes any EME call.
 *
 * The gate is on SoundCloud's page, NOT on the window. Startup used to wait for it before
 * creating any window at all, so a first launch showed nothing until the download finished,
 * and an offline one quit with no message (#96). Measured 2026-10-27 on fresh profiles:
 *
 *   - online, the install takes about 2s; with Widevine already installed it resolves ~100ms
 *     after startup;
 *   - offline, `whenReady()` rejects after about 4s ("Update check error"), and every later
 *     call returns that same rejection even once the network is back — so a retry has to be a
 *     fresh launch;
 *   - a view created BEFORE it resolves still gets Widevine once it navigates. That is what
 *     makes it safe to build the window first and hold back only the page.
 *
 * Without Widevine, SoundCloud is not loaded unless the user asks for it. Its protected tracks
 * would grey out and skip, which is indistinguishable from the bug v2 exists to fix — so going on
 * anyway is a button on the failure screen, never automatic (`continueWithoutWidevine`).
 */
type Widevine =
  | { state: 'pending'; slow: boolean }
  | { state: 'ready' }
  | { state: 'failed'; detail: string }
  /** It failed, and the user chose "Continue without Widevine" for this launch. */
  | { state: 'skipped'; detail: string }

let widevine: Widevine = { state: 'pending', slow: false }

/** After this, the "setting up" status admits it is taking longer than it should. */
const WIDEVINE_SLOW_MS = 20_000

function waitForWidevine(): void {
  const started = Date.now()

  const slow = setTimeout(() => {
    if (widevine.state !== 'pending') return
    widevine = { state: 'pending', slow: true }
    if (shell?.pageStatus?.kind === 'setting-up') showPageStatus(shell, startingStatus())
  }, WIDEVINE_SLOW_MS)

  components.whenReady().then(
    () => {
      clearTimeout(slow)
      widevine = { state: 'ready' }
      if (isDev) console.log(`[widevine] ready after ${Date.now() - started}ms`)
      startUpdates()
      if (!shell) return
      if (shell.pageStatus?.kind === 'setting-up') showPageStatus(shell, { kind: 'loading' })
      loadSoundCloud(shell, firstPage())
    },
    (error: unknown) => {
      clearTimeout(slow)
      const detail = describeComponentsError(error)
      widevine = { state: 'failed', detail }
      console.error(`[widevine] install failed after ${Date.now() - started}ms: ${detail}`)
      startUpdates()
      if (shell) showPageStatus(shell, { kind: 'setup-failed', detail })
      watchForLateWidevine()
    }
  )
}

/** How often to look again for Widevine after a failed install. A local read, no network. */
const LATE_WIDEVINE_CHECK_MS = 15_000

/**
 * After a failed install, notice when Chromium's updater finishes one by itself. `whenReady()`
 * never says so — every later call returns the first rejection — but the updater keeps trying in
 * the background, and the CDM it installs then works in this same process, in views made before
 * the failure and after it (measured 2026-10-28: about 100s after the network came back). Until
 * then this keeps looking, for as long as the app runs.
 */
function watchForLateWidevine(): void {
  setTimeout(() => {
    if (widevine.state !== 'failed' && widevine.state !== 'skipped') return
    const version = installedWidevineVersion(components.status(), components.WIDEVINE_CDM_ID)
    if (!version) {
      watchForLateWidevine()
      return
    }

    const wentOnWithout = widevine.state === 'skipped'
    widevine = { state: 'ready' }
    console.log(`[widevine] installed after all (${version}); protected tracks can play`)
    // Gone on without it: SoundCloud is open already, and can use Widevine from now on.
    if (wentOnWithout || !shell) return
    if (shell.pageStatus?.kind === 'setup-failed') {
      showPageStatus(shell, { kind: 'loading' })
      loadSoundCloud(shell, firstPage())
    }
  }, LATE_WIDEVINE_CHECK_MS)
}

/**
 * The updater starts once Widevine has settled either way: never before, so a first launch's
 * Widevine download has the line to itself. A failed Widevine install does not stop it — an
 * update may be the fix.
 */
function startUpdates(): void {
  startUpdater({
    auto: settings.get('general.checkForUpdates'),
    isSettingsOpen: () => Boolean(shell?.settings),
    showSettings: () => {
      showMainWindow()
      if (shell && !shell.settings) toggleSettings(shell)
    }
  })
}

/**
 * "Continue without Widevine", on "Couldn't set up playback": open SoundCloud anyway, for
 * networks that block Google's component updater, where Restart can never succeed. Protected
 * tracks then grey out and skip. For this launch only: nothing is saved, so the next launch tries
 * Widevine again.
 */
function continueWithoutWidevine(target: Shell): void {
  // Only from the screen that offers it, and only once.
  if (widevine.state !== 'failed' || target.pageStatus?.kind !== 'setup-failed') return
  widevine = { state: 'skipped', detail: widevine.detail }
  // In every build: a skip report from someone who pressed this is not the old bug coming back.
  console.warn(
    `[widevine] continuing without it (${widevine.detail}); protected tracks will not play`
  )
  showPageStatus(target, { kind: 'loading' })
  loadSoundCloud(target, firstPage())
}

/** What is holding up SoundCloud's first page right now. */
function startingStatus(): PageStatus {
  if (widevine.state === 'pending') return { kind: 'setting-up', slow: widevine.slow }
  if (widevine.state === 'failed') return { kind: 'setup-failed', detail: widevine.detail }
  return { kind: 'loading' }
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app
    .whenReady()
    .then(() => {
      registerIpc()
      // Synchronous, and before any view exists, so blocking is either fully on or
      // fully off from the first request — never half-applied mid-load. Safe mode never
      // loads it, so no filter can touch a single request.
      if (!SAFE_MODE) loadBlockerEngine()
      // Before the first view exists, so every view hears the shortcuts from its first key.
      startShortcuts({ actions: shortcutActions(), availability: playbackAvailability })
      applyShortcuts(settings.getAll())
      // What the playback and volume keys can do here; on Linux that takes asking two tools.
      void startPlayback(RUNNING_APP_ID).then(refreshShortcuts)
      showFront()
      startSleepTimer({
        pause: () => pressPlayback('playPause'),
        done: () => {
          settings.set('general.sleepTimer', 'off')
          broadcastSettings(settings.getAll())
          soundSleepChanged()
        }
      })
      startExtras()
      // And it is never kept for the next launch: a countdown from last night is not one anybody
      // means to keep.
      app.on('before-quit', () => {
        if (settings.get('general.sleepTimer') !== 'off')
          settings.set('general.sleepTimer', 'off')
      })
      createTray(showFront, {
        clickThrough: () => settings.get('pill.clickThrough'),
        setClickThrough: (on) => {
          settings.set('pill.clickThrough', on)
          applyLiveSettings()
          broadcastSettings(settings.getAll())
        },
        palette: () => {
          showMainWindow()
          if (shell) togglePalette(shell)
        },
        press: pressPlayback,
        ready: () => playbackAvailability().playback === 'ready',
        sleep: () => settings.get('general.sleepTimer'),
        setSleep: (choice) => {
          settings.set('general.sleepTimer', choice)
          applyLiveSettings()
          broadcastSettings(settings.getAll())
        }
      })
      // Plugins belong to the app, not the window, and none of them needs SoundCloud's page.
      // The audio engine first, so a plugin that shapes the sound has something to ask. Safe
      // mode never runs it: troubleshooting starts from SoundCloud's own sound.
      startAudioEngine({ safeMode: SAFE_MODE })
      startPlugins()
      app.on('activate', () => showMainWindow())
      app.on('second-instance', showFront)
      // After the window exists, so the wait is spent with something on screen.
      waitForWidevine()
    })
    .catch((error: unknown) => {
      console.error('[main] startup failed:', error)
      // The last resort, for a failure before there is any window to say it in. A native box
      // needs no renderer, so it works when nothing else does.
      dialog.showErrorBox(
        'ReSound couldn’t start',
        `${error instanceof Error ? error.message : String(error)}\n\n` +
          'Try starting ReSound with --safe-mode.'
      )
      app.quit()
    })
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

/**
 * Whether closing the window leaves the app running, and playing. Always on macOS, as for every
 * Mac app (the Dock brings it back). Elsewhere only with "Minimize to tray on close": there the
 * tray icon is the way back, with Quit in its menu, and starting the app again also brings the
 * window back, for desktops that show no tray at all.
 */
function keepsRunningWhenClosed(): boolean {
  return process.platform === 'darwin' || settings.get('general.minimizeToTray')
}

/** Recreate a closed window, or raise the existing one, from every entry point. */
/** Whether this app lives as the pill (the default), with the window opened from it. */
function launchesAsPill(): boolean {
  return !SAFE_MODE && settings.get('general.launchAs') === 'pill'
}

/** The pill's page, in the same identity as every view of ours. */
function showPillNow(): void {
  showPill(browserIdentity(), rendererUrl('pill'))
}

/**
 * Fold the window into the pill: the curtains meet over it, it hides (SoundCloud keeps playing in
 * it), and the pill comes up with its own curtains parting.
 */
function foldIntoPill(): void {
  const folding = shell
  if (!folding) return showPillNow()
  closeShowcase(folding)
  void playCurtain(folding, 'close').then(() => {
    if (!folding.window.isDestroyed()) folding.window.hide()
    clearCurtain(folding)
    showPillNow()
  })
}

/**
 * The first window at launch, and what the tray and a second launch bring back: the pill while
 * the app lives as one and the window is not up, otherwise the window.
 */
function showFront(): void {
  if (launchesAsPill() && !shell?.window.isVisible()) {
    if (!shell) showMainWindow({ hidden: true })
    showPillNow()
    return
  }
  showMainWindow()
}

function showMainWindow(options: { hidden?: boolean } = {}): void {
  if (!shell) {
    const next = createShell(browserIdentity(), options)
    shell = next
    // The Visualizer's strip, if the plugin chose one before this window existed (§22).
    setTrackLoaded(next, getNowPlaying() !== null)
    setVisualStrip(next, getVisualizer().strip !== null)
    setVisualViewAvailable(next, getVisualizer().view !== null)
    if (isDev) checkPageLanguages(next.header, browserIdentity().languages)
    next.window.on('close', (event) => {
      if (!quitting && launchesAsPill()) {
        event.preventDefault()
        foldIntoPill()
        return
      }
      if (quitting || !keepsRunningWhenClosed()) return
      // Keep SoundCloud's renderer (and its audio) alive until the user quits. Leave the
      // showcase first: a hidden window left full screen keeps its own Space on macOS.
      event.preventDefault()
      closeShowcase(next)
      next.window.hide()
    })
    // Windows sends no `before-quit` when it shuts down or logs off, so this says the same:
    // closing now is the end, not a trip to the tray.
    next.window.on('restore', () => {
      void playCurtain(next, 'open')
    })
    next.window.on('session-end', () => {
      quitting = true
    })
    // A full page load stops playback, and the new page reports again once its player bar
    // is drawn. Until then nothing is playing — and if the bar never turns up (a SoundCloud
    // redesign), that is still the truth rather than the last track hanging around forever.
    next.content.webContents.on('did-navigate', () => setNowPlaying(null))
    // A picture of the page wearing its theme, for Settings → Themes, once it has settled.
    next.content.webContents.on('did-finish-load', notePagePicture)
    next.content.webContents.on('render-process-gone', () => setNowPlaying(null))
    // Where the user goes, for "Where you left off" at the next launch.
    rememberLastPage(next.content.webContents)
    // A sign-in SoundCloud rejects and cannot clear sends its page to /logout forever; this clears
    // it and opens the start page, signed out (shared/sign-out-loop.ts).
    watchSignOutLoop(next.content.webContents, () =>
      startUrl(settings.get('general.startupUrl'))
    )
    // What the audio engine captures, while a plugin asks it to shape the sound (§21).
    attachAudioEngine({
      content: next.content.webContents,
      identity: next.identity,
      url: rendererUrl('audio')
    })
    next.window.once('closed', () => {
      if (shell === next) shell = null
      setNowPlaying(null)
      // Its own view is not the window's: the engine closes it, and waits for the next window.
      detachAudioEngine()
      // Nothing of the window is on screen any more, so no visualizer is either.
      forgetVisualPlaces()
      // The pill only stands in for this window; without it, it would keep the app open.
      destroyPill()
      // BaseWindow does not own the lifetime of its WebContentsViews.
      for (const view of [
        next.header,
        next.content,
        next.settings,
        next.onboarding,
        next.embedded,
        next.player,
        next.visualStrip,
        next.visualView,
        next.visualBackdrop,
        next.contextMenu,
        next.status,
        next.lyrics,
        next.showcase,
        next.sidebar,
        next.curtain,
        next.palette,
        next.frame
      ]) {
        if (view && !view.webContents.isDestroyed()) view.webContents.close()
      }
    })
    attachContextMenu(next)
    attachPageStatus(next)
    applyLiveSettings()
    // The first-run welcome, over everything below our bar while SoundCloud (and on a first
    // launch, Widevine) gets ready behind it. Left unfinished, it comes back with the window.
    onboardingDue ??= shouldOnboard(FIRST_RUN)
    if (onboardingDue) showWelcome(next)

    // SoundCloud only once Widevine is ready (see `waitForWidevine`), or once the user chose to go
    // on without it. A window opened after that — macOS reopening from the Dock — loads straight
    // away.
    if (widevine.state === 'ready' || widevine.state === 'skipped') {
      loadSoundCloud(next, firstPage())
    } else if (widevine.state === 'failed') showPageStatus(next, startingStatus())
    noticeSlowStart(next, startingStatus)
    return
  }

  if (options.hidden) return
  if (pillVisible()) hidePill()
  if (shell.window.isMinimized()) shell.window.restore()
  if (!shell.window.isVisible()) {
    // Shut curtains first, so the window appears behind them, then part them. The curtain view
    // needs a frame or two to paint itself shut: shown at once, the window came up with the
    // page in full view and the curtains parting over nothing (seen 2026-12-14).
    const opening = shell
    coverWithCurtain(opening)
    setTimeout(() => {
      if (opening.window.isDestroyed() || opening !== shell) return
      opening.window.show()
      opening.window.focus()
      void playCurtain(opening, 'open')
    }, 90)
    return
  }
  shell.window.focus()
}

function registerIpc(): void {
  /**
   * Only our own chrome may drive the window. v0.7.x dispatched window commands off
   * `console-message` strings from inside SoundCloud's page (`app.js:99`), which meant
   * any script on soundcloud.com could emit `BSCReceive|UISettingCloseApp` and quit the
   * app. Checking the sender closes that channel permanently.
   */
  const fromChrome = (event: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent): boolean =>
    shell !== null &&
    (event.sender === shell.header.webContents ||
      event.sender === shell.embedded?.webContents ||
      event.sender === shell.sidebar?.webContents)

  /**
   * The header drives the window; the settings panel only reads and writes settings, and so does
   * the first-run welcome, which asks the same questions.
   */
  const fromSettingsUi = (
    event: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent
  ): boolean =>
    fromChrome(event) ||
    event.sender === shell?.settings?.webContents ||
    event.sender === shell?.onboarding?.webContents

  ipcMain.on(CH.sidebarGo, (e, route: unknown) => {
    if (!shell || !fromChrome(e)) return
    const url = sidebarUrl(route)
    // A page load, never a click in SoundCloud's page (CLAUDE.md §7).
    if (url) void shell.content.webContents.loadURL(url).catch(() => undefined)
  })

  // Minimize: the curtains meet, then the window folds into the pill (or, launched as a window,
  // is minimized as usual). They part again when it comes back (`restore`, showMainWindow).
  ipcMain.on(CH.windowMinimize, (e) => {
    if (!fromChrome(e) || !shell) return
    if (launchesAsPill()) foldIntoPill()
    else {
      const folding = shell
      void playCurtain(folding, 'close').then(() => {
        if (!folding.window.isDestroyed()) folding.window.minimize()
      })
    }
  })

  ipcMain.on(CH.toPill, (e) => {
    if (fromChrome(e)) foldIntoPill()
  })

  const fromPill = (event: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent): boolean =>
    pillView()?.webContents === event.sender
  ipcMain.on(CH.pillPlayback, (e, action: unknown) => {
    if (!fromPill(e)) return
    if (action === 'previous') notePrevious()
    if (action === 'playPause' || action === 'next' || action === 'previous')
      pressPlayback(action)
  })
  ipcMain.on(CH.pillSleep, (e, choice: unknown) => {
    // Only the timer's own options; anything else is dropped by the schema's coerce anyway.
    if (!fromPill(e) || typeof choice !== 'string') return
    if (!['off', '30', '60', 'track'].includes(choice)) return
    settings.set('general.sleepTimer', choice)
    applyLiveSettings()
    broadcastSettings(settings.getAll())
    soundSleepChanged()
  })
  // Stretched by a grip: the size so far, then (done) kept as "Your own shape".
  ipcMain.on(CH.pillStretch, (e, shape: unknown) => {
    if (!fromPill(e) || typeof shape !== 'object' || shape === null) return
    const { width, height, done } = shape as {
      width?: unknown
      height?: unknown
      done?: unknown
    }
    if (typeof width !== 'number' || typeof height !== 'number') return
    if (!Number.isFinite(width) || !Number.isFinite(height)) return
    stretchPill(width, height)
    if (done === true) {
      settings.set('pill.size', 'free')
      settings.set('pill.width', Math.round(width))
      settings.set('pill.height', Math.round(height))
      broadcastSettings(settings.getAll())
    }
  })
  ipcMain.on(CH.pillVisual, (e, shown: unknown) => {
    if (!fromPill(e) || typeof shown !== 'boolean' || shown === pillVisualShown) return
    pillVisualShown = shown
    setAudioMood(!SAFE_MODE && (settings.get('pill.moodLight') || pillVisualShown))
  })
  // The card-shaped pill's quick buttons: only these, run as the palette runs them.
  ipcMain.on(CH.pillAction, (e, id: unknown) => {
    if (!fromPill(e) || typeof id !== 'string') return
    if (!['same-vibe', 'copy-link', 'lyrics-pane'].includes(id)) return
    if (id === 'lyrics-pane') {
      writeSettings({ 'pill.lyrics': !settings.get('pill.lyrics') })
      return
    }
    runPaletteCommand(`action:${id}`, '')
  })
  ipcMain.on(CH.pillHover, (e, state: unknown) => {
    if (!fromPill(e) || typeof state !== 'object' || state === null) return
    const { hover, peek } = state as { hover?: unknown; peek?: unknown }
    setPillHover({ hover: hover === true, peek: peek === true && settings.get('pill.peek') })
  })
  ipcMain.on(CH.pillSearch, (e, query: unknown) => {
    if (!fromPill(e) || typeof query !== 'string' || !query.trim()) return
    hidePill()
    openSoundCloudPage(searchUrl(query))
  })
  ipcMain.handle(CH.pillVolume, (e, action: unknown) =>
    fromPill(e) && (action === 'up' || action === 'down' || action === 'mute')
      ? changeVolume(action)
      : null
  )
  ipcMain.on(CH.pillCustomize, (e) => {
    if (!fromPill(e)) return
    hidePill()
    openSettingsAt('pill')
  })
  // The pill's right-click menu. Each item has the pill close its curtains first (pillClosing),
  // then act through pillDone, like its ≡ button.
  ipcMain.on(CH.pillMenu, (e) => {
    if (!fromPill(e)) return
    const closing = (action: PillAction) => () => {
      const view = pillView()
      if (view && !view.webContents.isDestroyed()) view.webContents.send(CH.pillClosing, action)
    }
    const setting =
      <K extends 'pill.size' | 'pill.colour' | 'pill.progress'>(key: K, value: Settings[K]) =>
      () => {
        settings.set(key, value)
        applyLiveSettings()
        broadcastSettings(settings.getAll())
      }
    const radio = <K extends 'pill.size' | 'pill.colour' | 'pill.progress'>(
      key: K,
      value: Settings[K],
      label: string
    ): Electron.MenuItemConstructorOptions => ({
      label,
      type: 'radio',
      checked: settings.get(key) === value,
      click: setting(key, value)
    })
    const playing = getNowPlaying()
    const window = pillWindow()
    Menu.buildFromTemplate([
      { label: 'Open ReSound', click: closing('expand') },
      ...(playing
        ? [
            {
              label: 'Open the showcase',
              click: () => {
                hidePill()
                showMainWindow()
                if (shell) openShowcase(shell)
              }
            }
          ]
        : []),
      { type: 'separator' },
      {
        label: 'Size',
        submenu: [
          radio('pill.size', 'dot', 'Tiny dot'),
          radio('pill.size', 'compact', 'Compact'),
          radio('pill.size', 'regular', 'Regular'),
          radio('pill.size', 'large', 'Large')
        ]
      },
      {
        label: 'Colour',
        submenu: [
          radio('pill.colour', 'accent', 'Your colour'),
          radio('pill.colour', 'artwork', 'The artwork’s colour'),
          radio('pill.colour', 'glass', 'Dark glass'),
          radio('pill.colour', 'black', 'Black')
        ]
      },
      {
        label: 'Progress',
        submenu: [
          radio('pill.progress', 'line', 'A line along the bottom'),
          radio('pill.progress', 'fill', 'The capsule fills up'),
          radio('pill.progress', 'off', 'None')
        ]
      },
      {
        label: 'Skin',
        submenu: (
          [
            ['capsule', 'Capsule'],
            ['vinyl', 'Vinyl record'],
            ['cassette', 'Cassette tape'],
            ['walkman', 'Walkman'],
            ['crystal', 'Crystal']
          ] as const
        ).map(([value, label]) => ({
          label,
          type: 'radio' as const,
          checked: settings.get('pill.skin') === value,
          click: () => {
            settings.set('pill.skin', value)
            broadcastSettings(settings.getAll())
          }
        }))
      },
      {
        label: 'Spin the record',
        type: 'checkbox',
        checked: settings.get('pill.artSpin'),
        click: () => {
          settings.set('pill.artSpin', !settings.get('pill.artSpin'))
          broadcastSettings(settings.getAll())
        }
      },
      { label: 'Pill settings…', click: () => openSettingsAt('pill') },
      ...(playing
        ? [
            { type: 'separator' as const },
            { label: 'Copy the track’s link', click: () => copyTrackLink(false) },
            { label: 'Copy a now-playing card', click: () => makeCard('copy') },
            { label: 'Save a now-playing card…', click: () => makeCard('save') },
            { label: 'Same vibe radio', click: () => sameVibe() }
          ]
        : []),
      { type: 'separator' },
      {
        label: 'Clicks pass through the pill',
        sublabel: 'Turn it off from the tray',
        type: 'checkbox',
        checked: settings.get('pill.clickThrough'),
        click: () => {
          settings.set('pill.clickThrough', !settings.get('pill.clickThrough'))
          applyLiveSettings()
          broadcastSettings(settings.getAll())
          refreshTray()
        }
      },
      {
        label: 'Hide the pill',
        sublabel: 'The tray icon brings it back',
        click: closing('hide')
      },
      { label: 'Quit ReSound', click: closing('quit') }
    ]).popup(window ? { window } : {})
  })
  ipcMain.on(CH.pillDone, (e, action: unknown) => {
    if (!fromPill(e) || !isPillAction(action)) return
    if (action === 'quit') return app.quit()
    hidePill()
    if (action === 'expand') showMainWindow()
  })
  ipcMain.on(CH.curtainDone, (e) => {
    if (shell && e.sender === shell.curtain?.webContents) shell.curtainDone?.()
  })

  ipcMain.on(CH.windowMaximizeToggle, (e) => {
    if (!fromChrome(e) || !shell) return
    if (shell.window.isMaximized()) shell.window.unmaximize()
    else shell.window.maximize()
  })

  ipcMain.on(CH.windowClose, (e) => {
    if (!fromChrome(e) || !shell) return
    // Launched as the pill, closing the window folds it back into the pill (Quit is the pill's
    // and the tray's). Otherwise the curtains meet first, then the window closes as before;
    // macOS hides the window in its close handler to keep playback running.
    if (launchesAsPill()) return foldIntoPill()
    const closing = shell
    void playCurtain(closing, 'close').then(() => {
      if (!closing.window.isDestroyed()) closing.window.close()
    })
  })

  ipcMain.on(CH.menuBarToggle, (e) => {
    if (!fromChrome(e)) return
    // "Hide the top bar until you point at it" hides our bar too, whatever this setting says,
    // so the button that brings our bar back has to turn that off as well, or it did nothing.
    if (settings.get('appearance.autoHideHeader')) {
      settings.set('appearance.autoHideHeader', false)
      settings.set('appearance.hideMenuBar', false)
    } else {
      settings.set('appearance.hideMenuBar', !settings.get('appearance.hideMenuBar'))
    }
    applyLiveSettings()
    // After applying, for the same reason as the settingsSet handler below.
    broadcastSettings(settings.getAll())
  })

  ipcMain.on(CH.settingsToggle, (e) => {
    if (fromChrome(e) && shell) toggleSettings(shell)
  })

  ipcMain.on(CH.settingsClose, (e) => {
    // Sent by the settings panel's own close button, so the sender is that view.
    if (shell && e.sender === shell.settings?.webContents) closeSettings(shell)
  })

  // The welcome's last step. `true` asks for SoundCloud's sign-in page next: loaded now if
  // SoundCloud is open, or as its first page once Widevine is ready (never before: §4).
  ipcMain.on(CH.onboardingFinish, (e, signIn: unknown) => {
    if (!shell || e.sender !== shell.onboarding?.webContents) return
    recordOnboardingFinished()
    onboardingDue = false
    closeOnboarding(shell)
    const open = widevine.state === 'ready' || widevine.state === 'skipped'
    if (signIn === true) {
      // A fresh page load, so a changed ad blocker applies to it as well.
      if (!open) signInNext = true
      else if (shell.pageStatus?.kind !== 'setup-failed') {
        void shell.content.webContents.loadURL(SIGN_IN_URL)
      }
    } else if (open && settings.get('advanced.adBlocker') !== adBlockerAtWelcome) {
      shell.content.webContents.reload()
    }
  })

  // Settings → About's "Show the welcome again".
  ipcMain.on(CH.onboardingOpen, (e) => {
    if (!shell || e.sender !== shell.settings?.webContents) return
    closeSettings(shell)
    showWelcome(shell)
  })

  ipcMain.on(CH.navBack, (e) => {
    if (fromChrome(e)) shell?.content.webContents.navigationHistory.goBack()
  })

  ipcMain.on(CH.navForward, (e) => {
    if (fromChrome(e)) shell?.content.webContents.navigationHistory.goForward()
  })

  ipcMain.on(CH.navReload, (e) => {
    // Settings too: its "Reload SoundCloud" beside a setting that applies to the next page load.
    const fromSettings = shell !== null && e.sender === shell.settings?.webContents
    if (fromChrome(e) || fromSettings) shell?.content.webContents.reload()
  })

  ipcMain.on(CH.navStop, (e) => {
    if (fromChrome(e)) shell?.content.webContents.stop()
  })

  /**
   * The right-click menu. Only its own overlay may drive it, and it sends verbs rather than
   * data: main acts on the request it sent (src/main/context-menu.ts), so a compromised
   * overlay could at most pick a menu item.
   */
  const fromContextMenu = (
    event: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent
  ): boolean => shell !== null && event.sender === shell.contextMenu?.webContents

  ipcMain.on(CH.contextMenuAction, (e, action: unknown, text: unknown) => {
    if (!fromContextMenu(e) || !shell || !isContextMenuAction(action)) return
    runContextMenuAction(shell, action, typeof text === 'string' ? text : '')
  })

  ipcMain.on(CH.contextMenuClose, (e) => {
    if (fromContextMenu(e) && shell) hideContextMenu(shell)
  })

  ipcMain.handle(CH.contextMenuGoToUrl, (e, text: unknown) => {
    if (!fromContextMenu(e) || !shell || typeof text !== 'string') return 'invalid'
    return goToUrlFromMenu(shell, text)
  })

  /**
   * SoundCloud's own light/dark setting, reported by the content preload.
   *
   * Sender-checked like everything else: only the SoundCloud view may send this, so a
   * compromised overlay cannot drive the others' colours. The payload is validated rather
   * than trusted — it crosses from the page's preload, which is the least trusted of ours.
   */
  ipcMain.on(CH.pageTheme, (e, theme: unknown) => {
    if (!shell || e.sender !== shell.content.webContents) return
    if (theme !== 'light' && theme !== 'dark') return
    setPageTheme(shell, theme)
  })

  /**
   * What is playing, reported by the content preload whenever SoundCloud's player bar
   * changes.
   *
   * Checked more strictly than any other channel. It must come from the content view, from
   * its top frame, while that frame is on soundcloud.com — so neither an embedded frame nor
   * a page the view navigated away to can post a track. v0.7.x's console-message channel had
   * none of this, and any script on the page could drive it. The payload is then rebuilt
   * field by field by `readNowPlaying`, never passed on as sent.
   */
  const fromSoundCloudPage = (event: Electron.IpcMainEvent): boolean => {
    if (!shell || event.sender !== shell.content.webContents) return false
    const frame = event.senderFrame
    return frame !== null && frame.parent === null && isSoundCloudUrl(frame.url)
  }

  // The page's preload asking for the stylesheet of SoundCloud's `/n/` iframe, once it loads.
  ipcMain.on(CH.frameReady, (e) => {
    if (!shell || !fromSoundCloudPage(e)) return
    sendFrameCss(shell)
  })

  ipcMain.on(CH.trackUpdate, (e, reading: unknown) => {
    if (!fromSoundCloudPage(e)) return
    logTrackLinks(reading)
    setNowPlaying(readNowPlaying(reading))
  })

  /**
   * A button on the page-status view. Only that view may press them — Restart and Quit act on
   * the whole app — and each is re-checked against what is actually on screen. Continuing
   * without Widevine is decided here, where the Widevine state lives; the rest in page-status.ts.
   */
  ipcMain.on(CH.pageStatusAction, (e, action: unknown) => {
    if (!shell || e.sender !== shell.status?.webContents || !isPageStatusAction(action)) return
    if (action === 'continue') continueWithoutWidevine(shell)
    else runPageStatusAction(shell, action)
  })

  /**
   * Any view we draw ourselves may read what is playing — and only those. SoundCloud's own
   * view is the source of this data, so it has no reason to ask for it back.
   */
  const fromOurViews = (event: Electron.IpcMainInvokeEvent): boolean =>
    shell !== null &&
    [
      shell.header,
      shell.sidebar,
      shell.settings,
      shell.embedded,
      shell.player,
      shell.contextMenu,
      shell.status,
      shell.lyrics,
      shell.showcase,
      shell.visualView,
      shell.visualBackdrop,
      pillView()
    ].some((view) => view?.webContents === event.sender)

  ipcMain.handle(CH.nowPlayingGet, (e) => (fromOurViews(e) ? getNowPlaying() : null))
  onNowPlayingChange(broadcastNowPlaying)

  // The pill and the curtains read Customize's settings; neither can write any.
  ipcMain.handle(CH.settingsGetAll, (e) =>
    fromSettingsUi(e) ||
    e.sender === pillView()?.webContents ||
    e.sender === shell?.curtain?.webContents
      ? e.sender === shell?.settings?.webContents || e.sender === shell?.onboarding?.webContents
        ? settings.getAll()
        : drawnSettings()
      : null
  )
  registerExtrasIpc(fromSettingsUi, fromOurViews)
  ipcMain.handle(CH.artworkColourGet, (e) => (fromOurViews(e) ? artworkAccent() : null))

  // So the settings panel can say safe mode is on, rather than show settings that are not in force.
  ipcMain.handle(CH.safeModeGet, (e) => (fromSettingsUi(e) ? SAFE_MODE : null))
  // And whether Glass is really under the window, so a ticked box never silently does nothing.
  ipcMain.handle(CH.glassStatusGet, (e) => (fromSettingsUi(e) ? glassStatus() : null))
  // Settings → Shortcuts: what the playback and volume keys can do here, which keys another app
  // holds, and the recorder saying it is listening (no shortcut answers while it does).
  ipcMain.handle(CH.shortcutStatusGet, (e) => (fromSettingsUi(e) ? shortcutStatus() : null))
  ipcMain.on(CH.shortcutRecording, (e, on: unknown) => {
    if (shell !== null && e.sender === shell.settings?.webContents)
      setRecording(e.sender, on === true)
  })
  onShortcutStatusChange(broadcastShortcutStatus)
  ipcMain.handle(CH.settingsAtLaunch, (e) => (fromSettingsUi(e) ? SETTINGS_AT_LAUNCH : null))
  ipcMain.on(CH.appRestart, (e) => {
    // The settings view's "Restart now" only. Never `app.relaunch()` directly (relaunch.ts).
    if (shell === null || e.sender !== shell.settings?.webContents) return
    relaunchAfterQuit()
    app.quit()
  })
  // And whether this launch went on without Widevine, so skipping tracks are not a surprise.
  ipcMain.handle(CH.widevineSkippedGet, (e) =>
    fromSettingsUi(e) ? widevine.state === 'skipped' : null
  )

  // The updater's line under "Update automatically", and its one button.
  ipcMain.handle(CH.updateStatusGet, (e) => (fromSettingsUi(e) ? getUpdateStatus() : null))
  ipcMain.on(CH.updateAction, (e, action: unknown) => {
    if (fromSettingsUi(e) && isUpdateAction(action)) runUpdateAction(action)
  })
  onUpdateStatusChange(broadcastUpdateStatus)

  // Whether Discord presence is working, for the line under its toggle in settings.
  ipcMain.handle(CH.presenceStatusGet, (e) => (fromSettingsUi(e) ? getPresenceStatus() : null))
  ipcMain.on(CH.presenceRetry, (e) => {
    if (fromSettingsUi(e)) retryPresenceNow()
  })
  onPresenceStatusChange(broadcastPresenceStatus)

  /*
   * The Plugins section. The settings UI may list, switch, configure and press, and that is
   * all: which plugins exist and what they may do is decided in main (src/main/plugins.ts).
   */
  ipcMain.handle(CH.pluginsList, (e) => (fromSettingsUi(e) ? listPlugins() : null))
  ipcMain.handle(
    CH.pluginSetEnabled,
    (e, id: unknown, enabled: unknown): PluginsResult | null => {
      if (!fromSettingsUi(e) || typeof id !== 'string' || typeof enabled !== 'boolean')
        return null
      return pluginResult(() => setPluginEnabled(id, enabled))
    }
  )
  ipcMain.handle(
    CH.pluginSetSetting,
    (e, id: unknown, key: unknown, value: unknown): PluginsResult | null => {
      if (!fromSettingsUi(e) || typeof id !== 'string' || typeof key !== 'string') return null
      return pluginResult(() => setPluginSetting(id, key, value))
    }
  )
  ipcMain.on(CH.pluginAction, (e, id: unknown, actionId: unknown) => {
    if (fromSettingsUi(e) && typeof id === 'string' && typeof actionId === 'string') {
      runPluginAction(id, actionId)
    }
  })
  ipcMain.on(CH.pluginsOpenFolder, (e) => {
    if (fromSettingsUi(e)) openPluginsFolder()
  })
  onPluginsChange(broadcastPlugins)

  // The CSS never leaves main — the panel only needs enough to draw a list, and shipping a
  // whole stylesheet over IPC for every render would be waste.
  ipcMain.handle(CH.themesList, (e) => (fromSettingsUi(e) ? themeSummaries() : null))
  ipcMain.handle(CH.themePicturesGet, (e) =>
    fromSettingsUi(e) ? currentThemePictures() : null
  )
  ipcMain.handle(CH.themeCopy, (e, id: unknown) => {
    if (!fromSettingsUi(e) || typeof id !== 'string') return { error: 'Not allowed.' }
    try {
      copyThemeToUserFolder(id)
      return { error: '' }
    } catch (error) {
      return { error: error instanceof Error ? error.message : String(error) }
    }
  })
  ipcMain.on(CH.themesOpenFolder, (e) => {
    if (fromSettingsUi(e)) openThemesFolder()
  })
  ipcMain.on(CH.themeOpenFile, (e, id: unknown) => {
    if (fromSettingsUi(e) && typeof id === 'string') openThemeFile(id)
  })

  // The Background setting's own picture. Main shows the dialog and does all the file handling;
  // the panel sends no path and gets back only a small preview.
  ipcMain.handle(CH.backgroundPicture, (e) => (fromSettingsUi(e) ? pictureThumbnail() : null))
  ipcMain.handle(CH.backgroundChoosePicture, async (e) => {
    if (!fromSettingsUi(e) || !shell) return { thumbnail: null, error: 'Not allowed.' }
    const result = await choosePicture(shell.window)
    if (result.status === 'cancelled') return { thumbnail: null, error: '' }
    if (result.status === 'failed') return { thumbnail: null, error: result.error }
    // Chosen: show it straight away, which is what choosing one means.
    settings.set('appearance.background', 'picture')
    applyLiveSettings()
    broadcastSettings(settings.getAll())
    return { thumbnail: pictureThumbnail(), error: '' }
  })

  // A theme file saved, added or deleted: the selected theme re-applies everywhere, and an open
  // panel redraws its list. This is what makes writing a theme feel live.
  watchUserThemes(() => {
    applyLiveSettings()
    const view = shell?.settings
    if (view && !view.webContents.isDestroyed()) {
      view.webContents.send(CH.themesChanged, themeSummaries())
    }
  })

  // `--bsc-cover` for themes: the artwork of what is playing, once per track.
  onNowPlayingChange((nowPlaying) => {
    if (shell) {
      // "Match the artwork": the cover's colour, then everything that wears it re-drawn.
      noteArtwork(shell.content.webContents.session, nowPlaying?.artwork ?? '', () => {
        if (settings.get('appearance.capsuleAccent') === 'artwork') applyLiveSettings()
        broadcastArtworkColour()
      })
    }
    noteTrackForNotification(nowPlaying)
    notePillIdle()
    if (shell) setContentCover(shell, nowPlaying?.artwork ?? '')
    // SoundCloud shows its player bar while a track is loaded, and the Visualizer's strip with it.
    if (shell) setTrackLoaded(shell, nowPlaying !== null)
    // The lyrics service only acts on a different track; the pane follows the clock itself.
    noticeNowPlaying(nowPlaying)
  })

  /**
   * The lyrics pane. Toggled from the player-bar button or the header (the right-click menu
   * toggles it in main); everything else comes from the pane itself, and is checked as such.
   */
  const fromLyrics = (event: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent): boolean =>
    shell !== null && event.sender === shell.lyrics?.webContents
  const fromShowcase = (event: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent): boolean =>
    shell !== null && event.sender === shell.showcase?.webContents
  // The showcase's own controls, through the one route to SoundCloud's player (main/playback.ts).
  ipcMain.on(CH.showcasePlayback, (e, action: unknown) => {
    if (fromShowcase(e) && isShowcasePlayback(action)) pressPlayback(action)
  })
  ipcMain.handle(CH.showcaseVolume, (e, action: unknown) =>
    fromShowcase(e) && isShowcaseVolume(action) ? changeVolume(action) : null
  )
  ipcMain.handle(CH.showcaseControlsGet, (e) => {
    if (!fromShowcase(e)) return null
    const can = playbackAvailability()
    return { playback: can.playback === 'ready', volume: can.volume === 'ready' }
  })
  const fromVisualStrip = (event: Electron.IpcMainInvokeEvent): boolean =>
    shell !== null && event.sender === shell.visualStrip?.webContents
  const fromVisualView = (
    event: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent
  ): boolean => shell !== null && event.sender === shell.visualView?.webContents
  const fromVisualBackdrop = (
    event: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent
  ): boolean => shell !== null && event.sender === shell.visualBackdrop?.webContents
  ipcMain.on(CH.lyricsToggle, (e) => {
    if (shell && (fromChrome(e) || e.sender === shell.player?.webContents)) toggleLyrics(shell)
  })
  ipcMain.on(CH.lyricsClose, (e) => {
    if (shell && fromLyrics(e)) closeLyrics(shell)
  })
  // The showcase shows the same lyrics, so it may read them too; only the pane changes them.
  ipcMain.handle(CH.lyricsGet, (e) =>
    fromLyrics(e) || fromShowcase(e) || e.sender === pillView()?.webContents
      ? getLyricsState()
      : null
  )
  ipcMain.on(CH.lyricsRetry, (e) => {
    if (fromLyrics(e)) retryLyrics()
  })
  ipcMain.on(CH.lyricsNudge, (e, seconds: unknown) => {
    // Half a second either way is all the pane offers, so nothing else is accepted.
    if (fromLyrics(e) && (seconds === 0.5 || seconds === -0.5)) nudgeLyrics(seconds)
  })
  onLyricsChange((state) => {
    for (const view of [shell?.lyrics, shell?.showcase, pillView()]) {
      if (view && !view.webContents.isDestroyed())
        view.webContents.send(CH.lyricsChanged, state)
    }
  })

  /** The full-screen showcase. Opened from the player-bar button or the header; only it closes. */
  ipcMain.on(CH.showcaseOpen, (e) => {
    if (shell && (fromChrome(e) || e.sender === shell.player?.webContents)) openShowcase(shell)
  })
  ipcMain.on(CH.showcaseClose, (e) => {
    if (shell && fromShowcase(e)) closeShowcase(shell)
  })

  /** The Visualizer's view of its own. Toggled from the player-bar button; only it closes itself. */
  ipcMain.on(CH.visualViewToggle, (e) => {
    if (shell && (fromChrome(e) || e.sender === shell.player?.webContents))
      toggleVisualView(shell)
  })
  ipcMain.on(CH.visualViewClose, (e) => {
    if (shell && fromVisualView(e)) closeVisualView(shell)
  })
  ipcMain.on(CH.visualViewLook, (e, raw: unknown) => {
    if (!fromVisualView(e)) return
    const look = LOOKS_FOR.view.find((one) => one === raw)
    if (look) setVisualViewLook(look)
  })

  /** The audio engine's view saying whether its capture works. That view only, shaped first. */
  ipcMain.on(CH.audioReport, (e, raw: unknown) => {
    if (!isAudioView(e.sender)) return
    const report = readAudioReport(raw)
    if (report) handleAudioReport(report)
  })

  // The Visualizer (§22): what the engine plays, frame by frame, to the views drawing it. From the
  // engine's view only, every frame shaped first; to the showcase, and to the strip under the
  // player while it is drawn (the showcase covers it while open).
  ipcMain.on(CH.visualFrame, (e, raw: unknown) => {
    if (!isAudioView(e.sender)) return
    const frame = readVisualFrame(raw)
    if (frame) handleVisualFrame(frame)
  })
  onVisualFrame((frame) => {
    if (!shell) return
    const strip =
      shell.visualStripShowing && !shell.showcase && !shell.visualView
        ? shell.visualStrip
        : null
    const own = shell.showcase ? null : shell.visualView
    const backdrop = shell.visualBackdropDrawn ? shell.visualBackdrop : null
    for (const view of [shell.showcase, strip, own, backdrop]) {
      if (view && !view.webContents.isDestroyed())
        view.webContents.send(CH.visualFrameChanged, frame)
    }
  })
  // The preset showing behind the page, so its like shortcut and menu item know what to like.
  ipcMain.on(CH.visualBackdropPreset, (e, raw: unknown) => {
    const name = readPresetName(raw)
    if (shell && name !== null && fromVisualBackdrop(e)) shell.visualBackdropPreset = name
  })
  // The liked presets, to the views that draw MilkDrop, and again on every change.
  ipcMain.handle(CH.milkdropLikesGet, (e) =>
    fromShowcase(e) || fromVisualView(e) || fromVisualBackdrop(e) ? getLikes() : null
  )
  onLikesChange((likes) => {
    if (!shell) return
    for (const view of [shell.showcase, shell.visualView, shell.visualBackdrop]) {
      if (view && !view.webContents.isDestroyed())
        view.webContents.send(CH.milkdropLikesChanged, likes)
    }
  })
  ipcMain.handle(CH.visualizerGet, (e) =>
    fromShowcase(e) || fromVisualStrip(e) || fromVisualView(e) || fromVisualBackdrop(e)
      ? getVisualizer()
      : null
  )
  // The strip's band goes while the engine has stepped aside: it would have nothing to draw.
  onAudioStatusChange((status) => {
    if (shell) setAudioStopped(shell, status.state === 'stopped')
  })
  onVisualizerChange((config) => {
    if (!shell) return
    // The strip's view exists while the plugin has chosen a look for it, and the view of its own
    // can be opened only then.
    setVisualStrip(shell, config.strip !== null)
    setVisualViewAvailable(shell, config.view !== null)
    const backdropWas = shell.visualBackdropWanted
    setVisualBackdropWanted(shell, config.backdrop !== null)
    // The Background steps aside for it, and comes back after (`currentBackground`).
    if (backdropWas !== shell.visualBackdropWanted) applyLiveSettings()
    for (const view of [
      shell.showcase,
      shell.visualStrip,
      shell.visualView,
      shell.visualBackdrop
    ]) {
      if (view && !view.webContents.isDestroyed())
        view.webContents.send(CH.visualizerChanged, config)
    }
  })

  ipcMain.handle(CH.settingsSet, (e, key: unknown, value: unknown) => {
    if (!fromSettingsUi(e)) return null
    settings.set(key, value)
    applyLiveSettings()
    // Read the store AFTER applying, never before. `applyLiveSettings` -> `applyBlocking` is
    // allowed to correct a setting — it turns the ad blocker back off when the engine failed
    // to load — and broadcasting a snapshot taken beforehand would overwrite that correction
    // with the value the user just clicked, leaving a ticked checkbox over a blocker that is
    // doing nothing. That is the exact failure `applyBlocking` exists to prevent.
    const next = settings.getAll()
    broadcastSettings(next)
    return next
  })

  // A Customize preset: many settings, one layout and one restyle of the page.
  ipcMain.handle(CH.settingsSetMany, (e, values: unknown) => {
    if (!fromSettingsUi(e) || typeof values !== 'object' || values === null) return null
    for (const [key, value] of Object.entries(values)) {
      if (isSettingKey(key)) settings.set(key, value)
    }
    applyLiveSettings()
    const next = settings.getAll()
    broadcastSettings(next)
    return next
  })

  /*
   * The two buttons under Settings → Advanced. The settings view only, not our bar or the
   * overlays: each undoes the user's own choices and cannot be taken back, and it is the view
   * that asked them first.
   */
  const fromSettingsView = (e: Electron.IpcMainInvokeEvent): boolean =>
    Boolean(shell?.settings) && e.sender === shell?.settings?.webContents

  ipcMain.handle(CH.settingsReset, (e) => {
    if (!fromSettingsView(e)) return false
    settings.reset()
    applyLiveSettings()
    // After applying, for the same reason as the settingsSet handler above.
    broadcastSettings(settings.getAll())
    console.log('[settings] reset to defaults')
    return true
  })

  ipcMain.handle(CH.siteDataClear, (e) => {
    if (!shell || !fromSettingsView(e)) return false
    return clearSiteData(shell)
  })
  ipcMain.handle(CH.browserSessionImport, (e) => {
    // The settings view, or the welcome's sign-in step, which offers the same import.
    const fromWelcome = shell !== null && e.sender === shell.onboarding?.webContents
    if (!shell || !(fromSettingsView(e) || fromWelcome)) return null
    return chooseAndImportBrowserSession(shell)
  })
}

/**
 * Settings → Advanced → "Import browser sign-in": main shows the file dialog, so no path and no
 * cookie value ever reaches a renderer. Only the sign-in is taken (cookie-import.ts).
 */
async function chooseAndImportBrowserSession(target: Shell): Promise<BrowserSessionImport> {
  const { canceled, filePaths } = await dialog.showOpenDialog(target.window, {
    title: 'Import your SoundCloud sign-in',
    properties: ['openFile'],
    // Both export formats, and anything else: a filter of .json alone hid a cookies.txt export,
    // so choosing one did nothing at all (2026-11-19).
    filters: [
      { name: 'Cookie export (JSON or cookies.txt)', extensions: ['json', 'txt'] },
      { name: 'All files', extensions: ['*'] }
    ]
  })
  const file = filePaths[0]
  if (canceled || !file) return { imported: 0, ignored: 0, error: '' }
  try {
    const result = await importSignIn(target.content.webContents.session, file)
    target.content.webContents.reload()
    return { ...result, error: '' }
  } catch (error) {
    // Our own problems are written for the settings row; anything else is the file system's.
    const message = error instanceof ImportProblem ? error.message : 'Couldn’t read that file.'
    if (!(error instanceof ImportProblem)) console.warn('[session-import] failed:', error)
    return { imported: 0, ignored: 0, error: message }
  }
}

/**
 * "Clear cache and site data": every cookie, all site storage and the HTTP cache, which signs the
 * user out of SoundCloud. The in-app form of deleting the profile folder, which cleared a "you
 * have been blocked" page on #97, without losing settings, plugins, the Last.fm connection or
 * Widevine (none of which are site data).
 *
 * SoundCloud's page is stopped first, by loading a blank one: still running, its scripts could
 * write back what is being cleared — DataDome's keeps its own cookie, the one most worth losing.
 * The page then opens again on the start page, signed out. Unless SoundCloud was not open
 * (Widevine not ready), which clearing must not change.
 */
async function clearSiteData(target: Shell): Promise<boolean> {
  const { webContents } = target.content
  const soundCloudOpen = widevine.state === 'ready' || widevine.state === 'skipped'

  let cleared = true
  try {
    if (soundCloudOpen) await webContents.loadURL('about:blank')
    await webContents.session.clearStorageData()
    await webContents.session.clearCache()
    console.log('[settings] cleared cache and site data')
  } catch (error) {
    cleared = false
    console.error('[settings] could not clear site data:', error)
  }

  if (soundCloudOpen && !webContents.isDestroyed()) {
    // Back would otherwise lead to the blank page, then to pages from before signing out. Run
    // ahead of window.ts's own listener, so the header's Back button reads the history after it
    // is cleared.
    webContents.prependOnceListener('did-navigate', () => webContents.navigationHistory.clear())
    loadSoundCloud(target, startUrl(settings.get('general.startupUrl')))
  }
  return cleared
}

/**
 * Follow the ad-blocker settings, and refuse to lie about them.
 *
 * If the engine could not load, the filter-list setting turns itself back off, so the
 * checkbox visibly unticks rather than claiming to block. A control that silently does
 * nothing is the exact failure the schema's `wired` flag exists to prevent.
 *
 * It only writes the store — it does not broadcast. Both callers re-read the store after
 * calling this and broadcast once, which is what makes the correction survive instead of
 * being overwritten by the snapshot the user's click produced.
 */
function applyBlocking(): void {
  if (SAFE_MODE) {
    // Off without touching the settings. The correction below would write `adBlocker: false`,
    // because safe mode never loaded the engine.
    setAudioAdBlocking(false)
    setBlockingEnabled(false)
    return
  }

  // Audio ads first, and unconditionally: this one needs no engine, so it is never turned
  // off on our own initiative the way the filter-list blocker below can be.
  setAudioAdBlocking(settings.get('advanced.blockAudioAds'))

  const wanted = settings.get('advanced.adBlocker')

  if (wanted && !isBlockerAvailable()) {
    setBlockingEnabled(false)
    settings.set('advanced.adBlocker', false)
    return
  }

  setBlockingEnabled(wanted)
}

/**
 * Tell every view we draw about a change in what is playing.
 *
 * All of them, whether or not they show it: a view that does not care simply never
 * subscribes, and keeping one rule means a new view gets it without anyone remembering to
 * add it here. It is cheap — a few short strings, at most once a second.
 */
function broadcastNowPlaying(nowPlaying: NowPlaying | null): void {
  if (!shell) return
  for (const view of [
    shell.header,
    shell.sidebar,
    shell.settings,
    shell.embedded,
    shell.player,
    shell.contextMenu,
    shell.status,
    shell.lyrics,
    shell.showcase,
    shell.visualView,
    shell.visualBackdrop,
    pillView()
  ]) {
    if (view && !view.webContents.isDestroyed()) {
      view.webContents.send(CH.nowPlayingChanged, nowPlaying)
    }
  }
}

/** Run a change to a plugin and answer with every row, plus the reason if it failed. */
function pluginResult(change: () => void): PluginsResult {
  try {
    change()
    return { plugins: pluginViews(), error: '' }
  } catch (error) {
    return {
      plugins: pluginViews(),
      error: error instanceof Error ? error.message : String(error)
    }
  }
}

/** Plugin rows change on their own (a status line, a button), so the open panel is told. */
function broadcastPlugins(): void {
  // Settings, and the welcome's Last.fm step, which shows the plugin's own line and buttons.
  for (const view of [shell?.settings, shell?.onboarding]) {
    if (view && !view.webContents.isDestroyed()) {
      view.webContents.send(CH.pluginsChanged, pluginViews())
    }
  }
}

/** The settings panel is the one view that shows it, and only while it is open. */
function broadcastUpdateStatus(status: UpdateStatus): void {
  const view = shell?.settings
  if (view && !view.webContents.isDestroyed()) {
    view.webContents.send(CH.updateStatusChanged, status)
  }
}

function broadcastShortcutStatus(status: ShortcutStatus): void {
  const view = shell?.settings
  if (view && !view.webContents.isDestroyed()) {
    view.webContents.send(CH.shortcutStatusChanged, status)
  }
}

function broadcastPresenceStatus(status: PresenceStatus): void {
  const view = shell?.settings
  if (view && !view.webContents.isDestroyed()) {
    view.webContents.send(CH.presenceStatusChanged, status)
  }
}

/** Tell every one of our own renderers about a settings change. */
function broadcastSettings(next: Settings): void {
  const drawn = batterySaved(next, onBattery)
  for (const view of [shell?.header, shell?.settings, shell?.onboarding]) {
    if (view && !view.webContents.isDestroyed()) view.webContents.send(CH.settingsChanged, next)
  }
  // The views that only draw get the settings as drawn: on battery, with the saver's changes.
  for (const view of [shell?.sidebar, shell?.curtain, pillView()]) {
    if (view && !view.webContents.isDestroyed())
      view.webContents.send(CH.settingsChanged, drawn)
  }
}

/**
 * Settings that take effect without a restart.
 *
 * `colorScheme` goes through `nativeTheme.themeSource`, which is what `prefers-color-scheme`
 * reports in every renderer we own. That means tokens.css needs no `data-theme` attribute
 * and no IPC of its own — the existing `@media (prefers-color-scheme: dark)` block just
 * starts following this setting. It reaches soundcloud.com too: `themeSource` rewrites
 * `prefers-color-scheme` for every web contents in the app, measured — a page loaded in
 * the content view reports `prefers-color-scheme: dark` the moment this is set to dark.
 */
/**
 * The CSS never leaves main — the panel only needs enough to draw a list, and shipping whole
 * stylesheets over IPC for every render would be waste.
 */
function themeSummaries(): ThemeSummary[] {
  return listThemes().map(
    ({
      id,
      name,
      author,
      version,
      description,
      builtIn,
      preview,
      overridesBuiltIn,
      mode,
      needsBackground
    }) => ({
      id,
      name,
      author,
      version,
      description,
      builtIn,
      preview,
      overridesBuiltIn,
      mode,
      needsBackground
    })
  )
}

/** The theme to apply: the setting, or none at all in safe mode. Read through here, never directly. */
function selectedTheme(): string {
  return SAFE_MODE ? NO_THEME : settings.get('appearance.theme')
}

/**
 * Whether the window should have glass under it: the Glass setting, unless this launch cannot
 * draw it. Safe mode turns it off like the theme (it also turns off hardware acceleration);
 * without hardware acceleration Chromium cannot hand the compositor see-through pixels, so the
 * window would only go dark.
 */
function glassWanted(): boolean {
  return HARDWARE_ACCELERATION && settings.get('appearance.glass') && glassAvailable()
}

/** Whether glass is under the window, or the first reason it is not (`describeGlassStatus`). */
function glassStatus(): GlassStatus {
  if (!settings.get('appearance.glass')) return 'off'
  if (SAFE_MODE) return 'safe-mode'
  if (!HARDWARE_ACCELERATION) {
    // Chromium reads the switch once, at launch: turned back on, it waits for a restart.
    return settings.get('advanced.hardwareAcceleration') ? 'restart' : 'no-acceleration'
  }
  if (!glassAvailable()) return 'not-built'
  return shell?.glass ? 'on' : 'refused'
}

/** The selected theme's `chrome` sections, into every view of ours that takes them. */
function applyChromeTheme(): void {
  const theme = findTheme(selectedTheme())
  // On glass, our bar is cleared to match SoundCloud's header beside it. Appended after the
  // theme's own sheet for the bar, so it wins over a theme's `--bsc-header-bg`. Only while glass
  // is really there (`shell.glass`), not merely wanted: where Windows refuses it, a cleared bar
  // showed the window's flat colour through a dark wash.
  const glass = shell?.glass ?? false
  // The Re:Zero themes' accent and roundness reach our own windows too, after the theme's sheet.
  const capsule = theme && isCapsuleTheme(theme.id) ? capsuleChromeCss(capsuleOptions()) : ''
  setChromeTheme((kind) =>
    [
      theme ? chromeCssFor(theme.sections, kind) : '',
      capsule,
      lookChromeCss(readLook(drawnSettings()), accentHex()),
      glass && kind === 'header' ? glassHeaderCss() : ''
    ]
      .filter(Boolean)
      .join('\n')
  )
}

/** Settings → Themes → Capsule look, for the Re:Zero themes (src/shared/capsule.ts). */
function capsuleOptions(): CapsuleOptions {
  return {
    accent: settings.get('appearance.capsuleAccent'),
    customAccent: settings.get('appearance.capsuleCustomAccent'),
    blur: settings.get('appearance.capsuleBlur'),
    glass: settings.get('appearance.capsuleGlass'),
    roundness: settings.get('appearance.capsuleRoundness'),
    glow: settings.get('appearance.capsuleGlow'),
    ambient: settings.get('appearance.capsuleAmbient'),
    ...(artworkAccent() ? { artworkColour: artworkAccent() ?? '' } : {}),
    ...(desktopAccent() ? { desktopColour: desktopAccent() ?? '' } : {})
  }
}

/** The accent as `r g b`, for the frame's sheet. */
function accentRgb(): string {
  return hexToRgb(capsuleColours(capsuleOptions()).accent).join(' ')
}

/**
 * The full window, on Settings at one section: the pill's "Customize…". Settings opens if it is
 * not, then is told the section once it has loaded (or at once, if it already had).
 */
function openSettingsAt(section: string): void {
  showMainWindow()
  const current = shell
  if (!current) return
  if (!current.settings) toggleSettings(current)
  const view = current.settings
  if (!view) return
  const send = (): void => {
    if (!view.webContents.isDestroyed()) view.webContents.send(CH.settingsOpenSection, section)
  }
  if (view.webContents.isLoading()) view.webContents.once('did-finish-load', send)
  else send()
}

function applyLiveSettings(): void {
  setSleepTimer(settings.get('general.sleepTimer'))
  // Discord presence belongs to the app rather than to a window, so it is applied before the
  // window check below.
  setPresenceOptions({
    enabled: settings.get('discord.enabled'),
    showWhenPaused: settings.get('discord.showWhenPaused'),
    showProgress: settings.get('discord.showProgress'),
    buttons: settings.get('discord.buttons'),
    showLogo: settings.get('discord.showLogo')
  })
  applyExtras()
  // App-wide too. Before the updater starts this only records the choice.
  setAutoUpdate(settings.get('general.checkForUpdates'))
  // The shortcuts belong to the app as well: the ones that work from other apps outlive the window.
  applyShortcuts(settings.getAll())
  // The pill is the app's too: it outlives the window.
  setPillSize(settings.get('pill.size'), pillShape())
  notePillIdle()

  if (!shell) {
    applyChromeTheme()
    return
  }
  const look = readLook(drawnSettings())
  // Smaller than the setting where the window cannot hold SoundCloud's page (window.ts).
  setPageZoom(shell, settings.get('appearance.zoomFactor') / 100)
  nativeTheme.themeSource = settings.get('appearance.colorScheme')
  applyBlocking()
  // Called after the zoom above, deliberately: the overlay's height and the CSS space it
  // reserves are both derived from the current zoom factor.
  setContentAppearance(shell, {
    // Hiding the top bar until pointed at implies giving SoundCloud's header the window.
    hideMenuBar:
      settings.get('appearance.hideMenuBar') || settings.get('appearance.autoHideHeader'),
    autoHideHeader: settings.get('appearance.autoHideHeader'),
    fullWidth: settings.get('appearance.fullWidthLayout'),
    theme: selectedTheme(),
    capsule: isCapsuleTheme(selectedTheme()) ? capsuleCss(capsuleOptions()) : '',
    look: [
      isCapsuleTheme(selectedTheme()) ? lookPageCss(look) : '',
      lookExtrasPageCss(look, accentHex(), new Date().getMonth()),
      hiddenArtistsCss(getListeningData().hidden)
    ]
      .filter(Boolean)
      .join('\n'),
    frame: {
      gap: look.frameGap,
      radius: look.pageRadius,
      sidebarRight: look.sidebarSide === 'right',
      css: glassWanted() ? '' : frameCss(look, accentRgb())
    },
    minimalNavigation: settings.get('appearance.minimalNavigation'),
    background: backgroundOptions(),
    playerButtons: settings.get('appearance.playerButtons'),
    sidebar: SAFE_MODE ? 'off' : settings.get('appearance.sidebar'),
    glass: glassWanted() ? glassTint(settings.get('appearance.glassTint')) : null
  })
  // The chosen picture travels in its own sheet, and only while it is the background.
  setContentPicture(shell, currentBackground() === 'picture' ? pictureDataUri() : '')
  // After setContentAppearance, which is what puts the glass under the window or takes it away.
  applyChromeTheme()
  notePagePicture()
}

/** Every theme's picture for the gallery, None's included (main/theme-pictures.ts). */
function currentThemePictures(): Record<string, string> {
  return themePictures([NO_THEME, ...listThemes().map((theme) => theme.id)])
}

/**
 * The page is wearing its theme: in a moment, take a picture of the whole window if it has none
 * of this CSS yet.
 * Only while the page itself is on screen as the theme draws it: not on glass (the picture would
 * show the glass, not the theme), not while the Visualizer is behind the page, which makes it
 * see-through and dark in the same way, not behind a page status, not in a hidden window.
 */
function notePagePicture(): void {
  const current = shell
  if (!current) return
  const id = selectedTheme()
  noteThemeOnPage({
    page: current.content.webContents,
    // The whole window: SoundCloud's page, and our bar over it while it shows.
    frame: () => {
      const { width, height } = current.window.getContentBounds()
      const views = [
        { contents: current.content.webContents, bounds: current.content.getBounds() }
      ]
      if (current.header.getVisible()) {
        views.push({ contents: current.header.webContents, bounds: current.header.getBounds() })
      }
      return { width, height, views }
    },
    id,
    css: id === NO_THEME ? '' : themeCss(id),
    canTake: () =>
      shell === current &&
      selectedTheme() === id &&
      !current.glass &&
      !current.visualBackdrop &&
      !(current.pageStatus && hidesPage(current.pageStatus)) &&
      current.window.isVisible() &&
      !current.window.isMinimized() &&
      isSoundCloudUrl(current.content.webContents.getURL()),
    onSaved: () => {
      const view = shell?.settings
      if (view && !view.webContents.isDestroyed()) {
        view.webContents.send(CH.themePicturesChanged, currentThemePictures())
      }
    }
  })
}

/**
 * What each shortcut in Settings → Shortcuts does (main/shortcuts.ts hears the keys). Each answers
 * whether it acted where the key was pressed, so a key that means nothing there reaches that view
 * as usual. `from` is null for a key pressed in another app.
 */
function shortcutActions(): Partial<Record<SettingKey, ShortcutAction>> {
  const playback =
    (action: Parameters<typeof pressPlayback>[0]): ShortcutAction =>
    () => {
      pressPlayback(action)
      return true
    }
  const volume =
    (action: Parameters<typeof changeVolume>[0]): ShortcutAction =>
    () => {
      void changeVolume(action)
      return true
    }
  /**
   * The page's keys act on SoundCloud's page from the bar, the page and the panels beside it, but
   * not from our own pages (Settings, the welcome), the showcase or the right-click menu, where
   * Ctrl+R or Alt+← would reach behind what the user is looking at.
   */
  const onPage =
    (act: (content: Electron.WebContents) => void): ShortcutAction =>
    (from) => {
      if (!shell || !from) return false
      const elsewhere = [shell.settings, shell.onboarding, shell.showcase, shell.contextMenu]
      if (elsewhere.some((view) => view?.webContents === from)) return false
      act(shell.content.webContents)
      return true
    }
  /** The zoom keys move the Zoom setting, so Settings and the next launch agree with the page. */
  const zoom = (next: (current: number) => number): ShortcutAction =>
    onPage(() => {
      settings.set('appearance.zoomFactor', next(settings.get('appearance.zoomFactor')))
      applyLiveSettings()
      broadcastSettings(settings.getAll())
    })

  return {
    'shortcuts.playPause': playback('playPause'),
    'shortcuts.nextTrack': playback('next'),
    'shortcuts.volumeUp': volume('up'),
    'shortcuts.volumeDown': volume('down'),
    'shortcuts.mute': volume('mute'),
    'shortcuts.reload': onPage((content) => content.reload()),
    'shortcuts.back': onPage((content) => {
      if (content.navigationHistory.canGoBack()) content.navigationHistory.goBack()
    }),
    'shortcuts.forward': onPage((content) => {
      if (content.navigationHistory.canGoForward()) content.navigationHistory.goForward()
    }),
    'shortcuts.zoomIn': zoom((current) => nextZoom(current, 'in')),
    'shortcuts.zoomOut': zoom((current) => nextZoom(current, 'out')),
    'shortcuts.zoomReset': zoom(() => 100),
    'shortcuts.backdropNextPreset': () => shell !== null && stepBackdropPreset(shell, 1),
    'shortcuts.backdropPreviousPreset': () => shell !== null && stepBackdropPreset(shell, -1),
    'shortcuts.backdropLikePreset': () => shell !== null && likeBackdropPreset(shell),
    'shortcuts.focusNext': (from) =>
      shell !== null && from !== null && moveFocusFrom(shell, from, false),
    'shortcuts.focusPrevious': (from) =>
      shell !== null && from !== null && moveFocusFrom(shell, from, true),
    // From anywhere in the window, and again to close it, as in VS Code, Slack and Discord.
    // Settings hears it itself while it has the keyboard, so it can fade out; the showcase covers
    // everything, so Settings would open unseen under it.
    'shortcuts.openSettings': (from) => {
      if (!shell || !from || shell.showcase || from === shell.settings?.webContents)
        return false
      toggleSettings(shell)
      return true
    },
    'shortcuts.commandPalette': () => {
      if (!shell) return false
      if (!shell.window.isVisible()) showMainWindow()
      togglePalette(shell)
      return true
    },
    'shortcuts.focusMode': () => {
      toggleFocusMode()
      return true
    },
    'shortcuts.copyLink': () => copyTrackLink(false),
    'shortcuts.copyLinkAtTime': () => copyTrackLink(true),
    'shortcuts.sameVibe': () => sameVibe(),
    'shortcuts.pillClickThrough': () => {
      settings.set('pill.clickThrough', !settings.get('pill.clickThrough'))
      applyLiveSettings()
      broadcastSettings(settings.getAll())
      refreshTray()
      return true
    },
    'shortcuts.previousTrack': () => {
      notePrevious()
      pressPlayback('previous')
      return true
    },
    // Search settings is Settings' own: it hears its key itself.
    'shortcuts.togglePill': () => {
      if (pillVisible()) {
        const view = pillView()
        if (view && !view.webContents.isDestroyed())
          view.webContents.send(CH.pillClosing, 'expand')
      } else foldIntoPill()
      return true
    }
  }
}

/** The cover's colour, to every view of ours that draws with it. */
function broadcastArtworkColour(): void {
  const colour = artworkAccent()
  for (const view of [shell?.sidebar, shell?.curtain, pillView()]) {
    if (view && !view.webContents.isDestroyed()) {
      view.webContents.send(CH.artworkColourChanged, colour)
    }
  }
}

/**
 * "Notify me when the track changes": one notification per new track, with its cover, only
 * while ReSound is not the window in front (then the track is already in view).
 */
let notifiedTrack = ''
function noteTrackForNotification(nowPlaying: NowPlaying | null): void {
  if (!nowPlaying || !nowPlaying.title) return
  const id = `${nowPlaying.url}|${nowPlaying.title}`
  if (id === notifiedTrack) return
  const first = notifiedTrack === ''
  notifiedTrack = id
  if (first || !nowPlaying.playing || !settings.get('general.trackNotifications')) return
  if (!Notification.isSupported()) return
  if (shell && shell.window.isVisible() && shell.window.isFocused()) return
  void quietNow().then((quiet) => {
    if (!quiet) showTrackNotification(nowPlaying)
  })
}

function showTrackNotification(nowPlaying: NowPlaying): void {
  const artwork = nowPlaying.artwork
  const notify = (icon?: Electron.NativeImage): void => {
    new Notification({
      title: nowPlaying.title,
      body: nowPlaying.artist,
      silent: true,
      ...(icon ? { icon } : {})
    }).show()
  }
  if (shell && /^https:\/\/i\d*\.sndcdn\.com\//.test(artwork)) {
    shell.content.webContents.session
      .fetch(artwork)
      .then(async (response) =>
        response.ok
          ? nativeImage.createFromBuffer(Buffer.from(await response.arrayBuffer()))
          : undefined
      )
      .then(
        (icon) => notify(icon && !icon.isEmpty() ? icon.resize({ width: 128 }) : undefined),
        () => notify()
      )
  } else notify()
}

/**
 * "Hide when nothing is playing": the pill goes 4 seconds after the music stops, and comes back
 * the moment it plays again.
 */
let idleTimer: ReturnType<typeof setTimeout> | null = null
function notePillIdle(): void {
  const playing = getNowPlaying()?.playing ?? false
  if (!settings.get('pill.hideWhenIdle') || playing) {
    if (idleTimer) clearTimeout(idleTimer)
    idleTimer = null
    setPillIdleHidden(false)
    return
  }
  if (idleTimer) return
  idleTimer = setTimeout(() => {
    idleTimer = null
    if (settings.get('pill.hideWhenIdle') && !getNowPlaying()?.playing) setPillIdleHidden(true)
  }, 4000)
}

/** What the Background shows: the setting, unless the selected theme needs one (`@background`). */
function currentBackground(): 'none' | 'artwork' | 'picture' {
  // Glass is the background while it is on: a picture laid over it hid the glass, and its
  // full-window blur is the kind of see-through effect that smeared on scroll (2026-11-10).
  if (glassWanted()) return 'none'
  // The same while the Visualizer is drawn behind the page: a picture over it would hide it.
  if (getVisualizer().backdrop !== null) return 'none'
  const theme = findTheme(selectedTheme())
  return backgroundSource(
    settings.get('appearance.background'),
    theme?.needsBackground ?? false
  )
}

/** The Background settings as the page stylesheet wants them, or null for no background. */
function backgroundOptions(): BackgroundOptions | null {
  const source = currentBackground()
  if (source === 'none') return null
  return {
    source,
    blur: settings.get('appearance.backgroundBlur'),
    strength: settings.get('appearance.backgroundStrength')
  }
}

// ── 0.11.0: your listening, the palette, sound, sharing and the desktop ─────────────────────────

/** Whether the computer runs on battery now (General → Save battery when unplugged). */
let onBattery = false

/** The settings as our views and the page draw them: on battery, with the saver's changes. */
function drawnSettings(): Settings {
  return batterySaved(settings.getAll(), onBattery)
}

/** The accent as `#rrggbb`, for the pointer and the desktop's colours. */
function accentHex(): string {
  return capsuleColours(capsuleOptions()).accent
}

/** No notifications while noctalia's Do Not Disturb is on (General → Quiet during DND). */
function quietNow(): Promise<boolean> {
  return settings.get('general.quietInDnd') ? doNotDisturb() : Promise.resolve(false)
}

/** The page SoundCloud shows now, for "Pin this page". */
function currentPage(): { url: string; title: string } | null {
  const content = shell?.content.webContents
  if (!content || content.isDestroyed()) return null
  const url = content.getURL()
  if (!isSoundCloudUrl(url)) return null
  const title = content
    .getTitle()
    .replace(/\s*\|\s*Listen online for free on SoundCloud\s*$/i, '')
  return { url: url.split('?')[0]?.split('#')[0] ?? url, title: title.slice(0, 120) || url }
}

/** A soundcloud.com page in the window: a page load, never a click in SoundCloud's page (§7). */
function openSoundCloudPage(url: string): void {
  if (!isSoundCloudUrl(url)) return
  showMainWindow()
  const content = shell?.content.webContents
  if (content && !content.isDestroyed()) void content.loadURL(url).catch(() => undefined)
}

function copyTrackLink(atTime: boolean): boolean {
  const playing = getNowPlaying()
  if (!playing?.url) return false
  clipboard.writeText(atTime ? linkAtTime(playing.url, playing.elapsed) : playing.url)
  return true
}

function sameVibe(): boolean {
  const playing = getNowPlaying()
  const url = playing?.url ? sameVibeUrl(playing.url) : null
  if (!url) return false
  hidePill()
  openSoundCloudPage(url)
  return true
}

/** Ask the pill to draw the now-playing card; it sends the picture back with `shareImage`. */
function makeCard(how: 'copy' | 'save'): void {
  const view = pillView()
  if (!view || view.webContents.isDestroyed()) {
    showPillNow()
    setTimeout(() => {
      const made = pillView()
      if (made && !made.webContents.isDestroyed()) made.webContents.send(CH.pillMakeCard, how)
    }, 1500)
    return
  }
  view.webContents.send(CH.pillMakeCard, how)
}

/** Focus mode: everything but the player steps back, the lyrics open, the motion slows. */
function toggleFocusMode(): void {
  const on = !settings.get('look.focusMode')
  settings.set('look.focusMode', on)
  applyLiveSettings()
  broadcastSettings(settings.getAll())
  if (!shell) return
  if (on && !shell.lyrics) toggleLyrics(shell)
  if (!on && shell.lyrics) closeLyrics(shell)
}

/**
 * Return by Death: going back in the first seconds of a track. A crimson curtain falls and lifts,
 * the pill flashes, and the death is counted (its achievement).
 */
function notePrevious(): void {
  if (!settings.get('listening.returnByDeath')) return
  const playing = getNowPlaying()
  if (!playing?.playing || playing.elapsed > 3) return
  noteReturnByDeath()
  const view = pillView()
  if (pillVisible() && view && !view.webContents.isDestroyed())
    view.webContents.send(CH.pillDeath)
  if (shell?.window.isVisible()) void playCurtain(shell, 'death')
}

function broadcastListening(): void {
  for (const view of [shell?.settings, shell?.sidebar, pillView()]) {
    if (view && !view.webContents.isDestroyed()) view.webContents.send(CH.listeningChanged)
  }
}

function broadcastCustomIcon(): void {
  const icon = customIconDataUrl()
  for (const view of [shell?.settings, shell?.sidebar, shell?.curtain, pillView()]) {
    if (view && !view.webContents.isDestroyed())
      view.webContents.send(CH.customIconChanged, icon)
  }
}

/** Write several settings, as a look does, and apply them. */
function writeSettings(values: Partial<Record<SettingKey, unknown>>): void {
  for (const [key, value] of Object.entries(values)) {
    if (isSettingKey(key)) settings.set(key, value)
  }
  applyLiveSettings()
  broadcastSettings(settings.getAll())
}

/** The look the day and night switch last put on, so it changes only at the hour's turn. */
let dayNightApplied = ''
function checkDayNight(): void {
  if (!settings.get('look.dayNight')) {
    dayNightApplied = ''
    return
  }
  const want = lookForHour(
    new Date().getHours(),
    Number(settings.get('look.dayStarts')),
    Number(settings.get('look.nightStarts')),
    settings.get('look.dayLook'),
    settings.get('look.nightLook')
  )
  if (want === dayNightApplied) return
  const preset = LOOK_PRESETS.find((p) => p.id === want)
  dayNightApplied = want
  if (preset) writeSettings(presetValues(preset))
}

let lastMonth = new Date().getMonth()
let lastHour = new Date().getHours()
let moodSentAt = 0
let lastIconKind = ''

/** Once, at startup. */
function startExtras(): void {
  startListening(currentPage, () => settings.get('listening.keepHistory'))
  let hiddenShown = JSON.stringify(getListeningData().hidden)
  onListeningChange(() => {
    broadcastListening()
    // Hiding an artist changes SoundCloud's page sheet.
    const hidden = JSON.stringify(getListeningData().hidden)
    if (hidden !== hiddenShown) {
      hiddenShown = hidden
      applyLiveSettings()
    }
  })
  onAchievement((achievement) => {
    if (!settings.get('listening.achievementNotifications') || !Notification.isSupported())
      return
    void quietNow().then((quiet) => {
      if (quiet) return
      new Notification({
        title: `Achievement: ${achievement.name}`,
        body: achievement.description,
        silent: true
      }).show()
    })
  })
  startSound({
    setPreset: (preset) => {
      settings.set('sound.eqPreset', preset)
      applyLiveSettings()
      broadcastSettings(settings.getAll())
    }
  })
  onBattery = powerMonitor.isOnBatteryPower()
  const powerChanged = (): void => {
    const now = powerMonitor.isOnBatteryPower()
    if (now === onBattery) return
    onBattery = now
    applyLiveSettings()
    broadcastSettings(settings.getAll())
  }
  powerMonitor.on('on-battery', powerChanged)
  powerMonitor.on('on-ac', powerChanged)
  // The mood light and the pill's visualizer: the beat to the pill, about 30 times a second,
  // only while one of them is on screen.
  onVisualFrame((frame) => {
    const mood = settings.get('pill.moodLight')
    if (!mood && !pillVisualShown) return
    const now = Date.now()
    if (now - moodSentAt < 33) return
    moodSentAt = now
    const view = pillView()
    if (!view || !pillVisible() || view.webContents.isDestroyed()) return
    if (mood) view.webContents.send(CH.pillLevel, moodLevel(frame.bands))
    if (pillVisualShown) view.webContents.send(CH.pillBands, pillBands(frame.bands))
  })
  // The seasons and the day and night looks change on the hour: looked at once a minute.
  const everyMinute = (): void => {
    const date = new Date()
    if (date.getHours() !== lastHour || date.getMonth() !== lastMonth) {
      lastHour = date.getHours()
      const monthChanged = date.getMonth() !== lastMonth
      lastMonth = date.getMonth()
      checkDayNight()
      if (monthChanged && settings.get('look.seasonal')) applyLiveSettings()
    }
    setTimeout(everyMinute, 60_000)
  }
  setTimeout(everyMinute, 60_000)
  // "Match my desktop": a new wallpaper (noctalia re-themes GTK from it) re-colours ReSound.
  startDesktopAccent(() => {
    if (settings.get('appearance.capsuleAccent') === 'desktop') {
      applyLiveSettings()
      broadcastSettings(settings.getAll())
    }
  })
  app.on('before-quit', () => {
    flushListening()
    stopSound()
    stopDesktopAccent()
  })
}

/** "Your own shape" (Settings → Pill): the capsule's width and height. */
function pillShape(): { width: number; height: number } {
  return { width: settings.get('pill.width'), height: settings.get('pill.height') }
}

/** The pill draws its visualizer (it is shaped as a card, and the setting is on). */
let pillVisualShown = false

/** 64 bands to the pill's 32, each pair's louder, rounded to two places (a small message). */
function pillBands(bands: readonly number[]): number[] {
  const out: number[] = []
  for (let i = 0; i + 1 < bands.length; i += 2) {
    out.push(Math.round(Math.max(bands[i] ?? 0, bands[i + 1] ?? 0) * 100) / 100)
  }
  return out
}

/** The 0.11.0 settings that belong to the app rather than the window: from applyLiveSettings. */
function applyExtras(): void {
  const drawn = drawnSettings()
  setPillSize(settings.get('pill.size'), pillShape())
  setPillPlacement({
    snap: settings.get('pill.snap'),
    remember: settings.get('pill.rememberPosition'),
    screen: settings.get('pill.screen'),
    hideOnWorkspaces: settings.get('pill.hideOnWorkspaces'),
    clickThrough: settings.get('pill.clickThrough')
  })
  applySound(settings.getAll())
  setAudioMood(!SAFE_MODE && (drawn['pill.moodLight'] || pillVisualShown))
  // The pill's lyric line: LRCLIB is asked only while it is turned on (CLAUDE.md §18).
  setLyricsWanted('pill', settings.get('pill.lyrics'))
  setStartAtLogin(settings.get('general.startAtLogin'))
  if (settings.get('look.exportColours')) {
    const colours = capsuleColours(capsuleOptions())
    writeDesktopColours({ ...colours, background: '#050507' })
  }
  checkDayNight()
  const iconKind = settings.get('look.moon')
  if (iconKind !== lastIconKind) {
    lastIconKind = iconKind
    broadcastCustomIcon()
  }
}

function registerExtrasIpc(
  fromSettingsUi: (e: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent) => boolean,
  fromOurViews: (e: Electron.IpcMainInvokeEvent) => boolean
): void {
  const fromPalette = (e: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent): boolean =>
    shell !== null && e.sender === shell.palette?.webContents
  const fromPillView = (e: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent): boolean =>
    pillView()?.webContents === e.sender

  ipcMain.handle(CH.listeningGet, (e) => (fromOurViews(e) ? getListeningView() : null))
  ipcMain.on(CH.listeningAction, (e, raw: unknown) => {
    if (!fromSettingsUi(e) && !fromPillView(e)) return
    const action = readListeningAction(raw)
    if (action) applyListening(action)
  })
  ipcMain.on(CH.openPage, (e, url: unknown) => {
    if (!fromSettingsUi(e) && !fromPillView(e)) return
    if (typeof url !== 'string' || !isSoundCloudUrl(url)) return
    if (fromPillView(e)) hidePill()
    if (shell?.settings && fromSettingsUi(e)) closeSettings(shell)
    openSoundCloudPage(url)
  })

  ipcMain.on(CH.paletteClose, (e) => {
    if (shell && fromPalette(e)) closePalette(shell)
  })
  ipcMain.on(CH.paletteRun, (e, id: unknown, arg: unknown) => {
    if (!shell || !fromPalette(e)) return
    const run = readPaletteRun(id, arg)
    if (!run) return
    closePalette(shell)
    runPaletteCommand(run.id, run.arg)
  })

  ipcMain.handle(CH.shareImage, async (e, png: unknown, how: unknown, name: unknown) => {
    if (!fromPillView(e) && !fromSettingsUi(e)) return false
    if (typeof png !== 'string' || !png.startsWith('data:image/png;base64,')) return false
    if (png.length > 12_000_000 || (how !== 'copy' && how !== 'save')) return false
    const image = nativeImage.createFromDataURL(png)
    if (image.isEmpty()) return false
    if (how === 'copy') {
      clipboard.writeImage(image)
      return true
    }
    const safeName =
      (typeof name === 'string' ? name : 'resound')
        .replace(/[^\p{L}\p{N} ._-]+/gu, '')
        .trim()
        .slice(0, 80) || 'resound'
    const options: Electron.SaveDialogOptions = {
      title: 'Save the picture',
      defaultPath: join(app.getPath('pictures'), `${safeName}.png`),
      filters: [{ name: 'PNG picture', extensions: ['png'] }]
    }
    const parent = pillWindow() ?? shell?.window ?? null
    const result = parent
      ? await dialog.showSaveDialog(parent, options)
      : await dialog.showSaveDialog(options)
    if (result.canceled || !result.filePath) return false
    writeFileSync(result.filePath, image.toPNG())
    return true
  })

  ipcMain.handle(CH.customIconChoose, async (e) => {
    if (!shell || e.sender !== shell.settings?.webContents) return false
    const chosen = await chooseCustomIcon(shell.window)
    if (chosen) {
      settings.set('look.moon', 'custom')
      applyLiveSettings()
      broadcastSettings(settings.getAll())
      broadcastCustomIcon()
    }
    return chosen
  })
  ipcMain.handle(CH.customIconGet, (e) =>
    fromOurViews(e) || e.sender === shell?.curtain?.webContents ? customIconDataUrl() : ''
  )

  ipcMain.handle(CH.lookShare, async (e, how: unknown) => {
    if (!shell || e.sender !== shell.settings?.webContents) return ''
    if (how === 'copy') {
      clipboard.writeText(exportLook(settings.getAll()))
      return 'Copied. Paste it to a friend, who pastes it back here.'
    }
    if (how === 'save') {
      const result = await dialog.showSaveDialog(shell.window, {
        title: 'Save this look',
        defaultPath: join(app.getPath('documents'), 'my-resound-look.json'),
        filters: [{ name: 'ReSound look', extensions: ['json'] }]
      })
      if (result.canceled || !result.filePath) return ''
      writeFileSync(result.filePath, exportLook(settings.getAll()))
      return 'Saved.'
    }
    let text: string
    if (how === 'paste') text = clipboard.readText()
    else if (how === 'load') {
      const result = await dialog.showOpenDialog(shell.window, {
        title: 'Load a look',
        properties: ['openFile'],
        filters: [{ name: 'ReSound look', extensions: ['json'] }]
      })
      const path = result.filePaths[0]
      if (result.canceled || !path) return ''
      try {
        text = readFileSync(path, 'utf8')
      } catch {
        return 'That file couldn’t be read.'
      }
    } else return ''
    const values = importLook(text)
    if (!values) return 'That isn’t a ReSound look.'
    writeSettings(values)
    return 'Look applied.'
  })
}

function runPaletteCommand(id: string, arg: string): void {
  if (!shell) return
  if (id === 'search') return openSoundCloudPage(searchUrl(arg))
  const [kind, name = ''] = id.split(':')
  if (kind === 'page') {
    const url = PAGE_URLS[name]
    if (url) openSoundCloudPage(url)
    return
  }
  if (kind === 'look') {
    const preset = LOOK_PRESETS.find((p) => p.id === name)
    if (preset) writeSettings(presetValues(preset))
    return
  }
  if (kind === 'settings') return openSettingsAt(name)
  if (kind === 'set') {
    const set = readSetCommand(id)
    if (set) writeSettings({ [set.key]: set.value })
    return
  }
  switch (name) {
    case 'play-pause':
      return pressPlayback('playPause')
    case 'next':
      return pressPlayback('next')
    case 'previous':
      notePrevious()
      return pressPlayback('previous')
    case 'same-vibe':
      return void sameVibe()
    case 'copy-link':
      return void copyTrackLink(false)
    case 'copy-link-time':
      return void copyTrackLink(true)
    case 'card-copy':
      return makeCard('copy')
    case 'card-save':
      return makeCard('save')
    case 'lyrics':
      return toggleLyrics(shell)
    case 'showcase':
      return openShowcase(shell)
    case 'focus':
      return toggleFocusMode()
    case 'pill':
      return foldIntoPill()
    case 'listening':
      return openSettingsAt('listening')
    case 'pin-current':
      return applyListening({ kind: 'pin-current' })
    case 'hide-artist':
      return applyListening({ kind: 'hide-current-artist' })
    case 'sleep-30':
    case 'sleep-track':
    case 'sleep-off':
      settings.set(
        'general.sleepTimer',
        name === 'sleep-30' ? '30' : name === 'sleep-track' ? 'track' : 'off'
      )
      applyLiveSettings()
      broadcastSettings(settings.getAll())
      soundSleepChanged()
      return
    case 'reload':
      return shell.content.webContents.reload()
    case 'shortcuts':
      return openSettingsAt('shortcuts')
    case 'click-through':
      writeSettings({ 'pill.clickThrough': !settings.get('pill.clickThrough') })
      refreshTray()
      return
  }
}
