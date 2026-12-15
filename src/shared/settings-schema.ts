/**
 * The single source of truth for settings.
 *
 * Every setting is defined exactly once, here. The TypeScript type, the settings form,
 * the persisted defaults and the validation all derive from this object. v0.7.x defined
 * each setting in four places — markup in `app/index.html`, a `dbResolve` in
 * `settings.js`, a `dbSetItem` in `updateLS()`, and a `querySelector` + listener in
 * `ui.js` — and they drifted.
 *
 * Adding a setting means adding one entry here and nothing else.
 */

import { joinKeys, parseKeys } from './shortcuts'
import { CAPSULE_ACCENT_LABELS, CAPSULE_ACCENT_OPTIONS } from './capsule'

export const SECTIONS = [
  'general',
  'appearance',
  'themes',
  'customize',
  // The pill player: its size and shape, what it shows, and where it goes.
  'pill',
  'sound',
  'discord',
  'plugins',
  'shortcuts',
  'advanced',
  // Your listening: the stats, Wrapped, history, ratings, folders and achievements
  // (Listening.svelte), then its few settings.
  'listening',
  // No settings of its own: the version, what is new in it, and where to report a problem.
  'about'
] as const

export type Section = (typeof SECTIONS)[number]

/**
 * How each section is written in the UI. Capitalising the key gave "Lastfm", and no
 * amount of CSS fixes a name that has a full stop in the middle of it.
 */
export const SECTION_LABELS: Record<Section, string> = {
  general: 'General',
  appearance: 'Appearance',
  themes: 'Themes',
  customize: 'Customize',
  pill: 'Pill',
  sound: 'Sound',
  discord: 'Discord',
  plugins: 'Plugins',
  shortcuts: 'Shortcuts',
  advanced: 'Advanced',
  listening: 'Your listening',
  about: 'About'
}

/** Rendered under a control whose effect is not immediate. */
export const APPLIES_NOTES = {
  reload: 'Applies to the next page load — reload SoundCloud to see it now.',
  restart: 'Takes effect after restarting ReSound.'
} as const

type Base = {
  readonly label: string
  readonly section: Section
  /** Shown under the control in the settings UI. */
  readonly help?: string
  /**
   * Set to `false` while the feature behind a setting does not exist yet. The settings
   * panel renders those disabled with a "not implemented yet" note instead of offering a
   * control that silently does nothing. Omit it once the setting is actually read
   * somewhere — an omitted `wired` means the setting works.
   *
   * This exists because the schema is written ahead of the features. Without it, the
   * release meant to restore trust would ship eight toggles that do nothing.
   */
  readonly wired?: false
  /**
   * When the effect lands, if not immediately. Omitted means immediate.
   *
   * Most settings apply live: the main process reads them per request or re-injects CSS
   * into the open document. A few cannot. Saying so in the schema rather than in prose
   * keeps the claim next to the setting and testable — see the guard in the test that
   * forbids hand-typed "requires a restart" help strings.
   */
  readonly applies?: 'reload' | 'restart'
  /**
   * A live line under the control saying whether the feature behind it is actually working,
   * when that can change without the setting changing. `discord`: whether the Discord app is
   * running and connected. `updates`: what the updater is doing, with its one button (check,
   * download, restart to install, open the download page). `glass`: why there is no glass under
   * the window while the box is ticked (safe mode, hardware acceleration off, before Windows 11).
   * `playback`, `volume`: why a group of shortcuts cannot reach SoundCloud on this computer.
   * A ticked box over a feature that cannot work right now is a control that silently does
   * nothing — the line is how the panel says so.
   */
  readonly statusFrom?: 'discord' | 'updates' | 'glass' | 'playback' | 'volume'
  /**
   * Drawn by its own component in the settings panel instead of as an ordinary row, because a
   * plain control would not do: `themes` is the theme list (Themes.svelte), `background` the
   * background picker with its preview (Background.svelte), `keys` a shortcut's "Also in other
   * apps" switch, drawn inside that shortcut's row (its `anywhere`). The value is still stored,
   * coerced and defaulted from this schema like every other setting.
   */
  readonly drawnBy?: 'themes' | 'background' | 'keys'
  /**
   * The only platforms where the setting can do anything, when it is not all of them. The panel
   * leaves the row out elsewhere rather than offer a switch that silently does nothing (the same
   * honesty as `wired`); the value is still stored and defaulted everywhere, so a profile moved
   * between machines keeps it.
   */
  readonly platforms?: readonly ('win32' | 'darwin' | 'linux')[]
  /**
   * The heading this setting sits under in its section, so a long section reads in groups
   * ("Window", "Player"). A group's settings must be next to each other here; the panel starts a
   * new heading wherever the group changes.
   */
  readonly group?: string
  /**
   * A small drawing of the window beside the row, showing what the setting changes. It follows
   * the setting, so switching it shows the difference (renderer/settings/SettingFigure.svelte).
   */
  readonly figure?: 'hide-bar' | 'auto-hide' | 'stretch-bars' | 'minimal-nav' | 'player-buttons'
}

export type SettingDef =
  | (Base & { readonly kind: 'boolean'; readonly default: boolean })
  | (Base & {
      readonly kind: 'number'
      readonly default: number
      readonly min: number
      readonly max: number
      readonly step?: number
      /** Printed beside the field, so the number says what it counts ("%"). */
      readonly unit?: string
      /** Drawn as a slider with its value beside it, like the Background's, not a typed field. */
      readonly slider?: true
    })
  | (Base & { readonly kind: 'string'; readonly default: string })
  | (Base & {
      /**
       * A shortcut: up to two key combinations, separated by a space, or '' for none
       * (src/shared/shortcuts.ts says how they are written). Drawn as key chips you press to record
       * new keys (ShortcutKeys.svelte); main listens for them (main/shortcuts.ts).
       */
      readonly kind: 'keys'
      readonly default: string
      /**
       * The boolean setting saying whether these keys also work while another app is in front
       * (`globalShortcut`), drawn in this row. Only the playback and volume keys have one: a key
       * that reloads or zooms SoundCloud's page means nothing from another app.
       */
      readonly anywhere?: string
    })
  | (Base & {
      readonly kind: 'enum'
      readonly default: string
      readonly options: readonly string[]
      /** What the panel shows for each option. A dropdown it draws must name every one (pinned). */
      readonly labels?: Readonly<Record<string, string>>
      /** Drawn as a row of picture tiles, one per option, instead of a dropdown (SettingFigure). */
      readonly tiles?: true
    })

export const SETTINGS = {
  // Where each choice goes, and which pages "Where you left off" may reopen: src/shared/start-page.ts.
  // `stream` keeps SoundCloud's old name for its Feed: renaming a stored value would need a
  // settings-version step, for nothing.
  'general.startupUrl': {
    kind: 'enum',
    default: 'discover',
    options: ['discover', 'stream', 'library', 'lastVisited'],
    labels: {
      discover: 'Home',
      stream: 'Feed',
      library: 'Library',
      lastVisited: 'Where you left off'
    },
    label: 'On startup, open',
    section: 'general',
    help: 'The SoundCloud page you see first. Where you left off opens the page you last had open.'
  },
  // Not kept across launches in effect: main arms it when it changes and sets it back to Off when
  // it fires, and a launch always starts with it Off (main/sleep-timer.ts).
  'general.sleepTimer': {
    kind: 'enum',
    default: 'off',
    options: ['off', '15', '30', '45', '60', '90', '120', 'track'],
    labels: {
      off: 'Off',
      '15': '15 minutes',
      '30': '30 minutes',
      '45': '45 minutes',
      '60': '1 hour',
      '90': '1½ hours',
      '120': '2 hours',
      track: 'At the end of this track'
    },
    label: 'Sleep timer',
    section: 'general',
    help: 'Pauses SoundCloud when the time is up. Also in the tray menu.'
  },
  'general.trackNotifications': {
    kind: 'boolean',
    default: false,
    label: 'Notify me when the track changes',
    section: 'general',
    help: 'A notification with the cover, title and artist, only while ReSound isn’t in front.'
  },
  'general.quietInDnd': {
    kind: 'boolean',
    default: true,
    label: 'Quiet during Do Not Disturb',
    section: 'general',
    help: 'No track or achievement notifications while noctalia’s Do Not Disturb is on.'
  },
  'general.startAtLogin': {
    kind: 'boolean',
    default: false,
    label: 'Start when you log in',
    section: 'general',
    help: 'Opens ReSound as the pill when your desktop starts.'
  },
  'general.batterySaver': {
    kind: 'boolean',
    default: false,
    label: 'Save battery when unplugged',
    section: 'general',
    help: 'On battery: no animations, wallpaper, mood light or visualizer.'
  },
  // Read when the window closes (`keepsRunningWhenClosed` in index.ts), so it applies at once.
  'general.minimizeToTray': {
    kind: 'boolean',
    default: false,
    label: 'Minimize to tray on close',
    section: 'general',
    // macOS always keeps the app running when its window closes, so the switch would do nothing.
    platforms: ['win32', 'linux'],
    help:
      'Closing the window keeps the music playing. Click the tray icon, or open ' +
      'ReSound again, to bring it back; Quit in the tray menu ends it.'
  },
  // The key keeps its old name so stored values carry over; it now governs downloading and
  // installing as well as checking (main/updater.ts).
  'general.checkForUpdates': {
    kind: 'boolean',
    default: true,
    label: 'Update automatically',
    section: 'general',
    statusFrom: 'updates',
    help:
      'Downloads new versions from GitHub in the background and installs them when you quit. ' +
      'When it’s off, nothing is checked until you ask.'
  },

  // Pictures rather than a dropdown: a light window, a dark one, and the two together.
  'appearance.colorScheme': {
    kind: 'enum',
    default: 'system',
    options: ['system', 'light', 'dark'],
    labels: { system: 'System', light: 'Light', dark: 'Dark' },
    tiles: true,
    label: 'Light or dark',
    section: 'appearance',
    help:
      'For ReSound’s own bar and panels, and for SoundCloud’s page when it follows ' +
      'your computer. System matches your computer’s setting.'
  },
  // The pill player (main/pill.ts): a small floating capsule over every app.
  'general.launchAs': {
    kind: 'enum',
    default: 'pill',
    options: ['pill', 'window'],
    labels: { pill: 'The floating pill player', window: 'The full window' },
    label: 'On launch, show',
    section: 'general',
    help: 'The pill floats over your other apps; its expand button opens the full window.'
  },
  // Our own navigation rail (renderer/sidebar), in place of SoundCloud's header links.
  'appearance.sidebar': {
    kind: 'enum',
    default: 'labels',
    options: ['labels', 'icons', 'off'],
    labels: { labels: 'Icons and names', icons: 'Icons only', off: 'Off' },
    label: 'Sidebar',
    section: 'appearance',
    group: 'Window',
    help: 'A pill-shaped rail at the left with Home, Feed, your Library, Likes, Playlists and more.'
  },
  'appearance.hideMenuBar': {
    kind: 'boolean',
    default: false,
    label: 'Hide the ReSound bar',
    section: 'appearance',
    group: 'Window',
    figure: 'hide-bar',
    help:
      'Gives the whole window to SoundCloud and moves the window buttons into its header. ' +
      'The expand button on either bar turns it on and off.'
  },
  // A browser's compact mode (Zen's, the user's reference): main watches the pointer and slides
  // SoundCloud's header in when it touches the top edge (`watchAutoHideHeader` in window.ts).
  'appearance.autoHideHeader': {
    kind: 'boolean',
    default: false,
    label: 'Hide the top bar until you point at it',
    section: 'appearance',
    group: 'Window',
    figure: 'auto-hide',
    help:
      'SoundCloud’s header slides out of sight and comes back when the pointer touches the ' +
      'top of the window. Hides the ReSound bar too.'
  },
  'appearance.zoomFactor': {
    kind: 'number',
    default: 100,
    min: 10,
    max: 500,
    step: 5,
    unit: '%',
    label: 'Zoom',
    section: 'appearance',
    group: 'SoundCloud’s page',
    help: 'Makes SoundCloud’s page bigger or smaller, in percent. ReSound’s own bar and panels keep their size.'
  },
  'appearance.fullWidthLayout': {
    kind: 'boolean',
    default: true,
    label: 'Stretch the SoundCloud bars',
    section: 'appearance',
    group: 'SoundCloud’s page',
    figure: 'stretch-bars',
    help:
      'Stretches SoundCloud’s top menu and player across the whole window, instead of ' +
      '1240px in the middle. The page itself keeps its own layout.'
  },
  // On by default since the lyrics button works (2026-10-28). Independent of `hideMenuBar`: that
  // setting owns the header overlay because that overlay carries the only way back, which has
  // nothing to do with the player.
  'appearance.playerButtons': {
    kind: 'boolean',
    default: true,
    label: 'Show extra buttons in the player bar',
    section: 'appearance',
    group: 'Player',
    figure: 'player-buttons',
    help:
      'Adds buttons for the lyrics and the full-screen view beside SoundCloud’s play ' +
      'controls, and one for the Visualizer while its plugin is on.'
  },

  // Not a theme: it goes on top of whichever theme is selected, so it can be combined with any
  // of them. It was a theme until 2026-10-27; `upgradeValues` moves old choices onto it.
  'appearance.minimalNavigation': {
    kind: 'boolean',
    default: false,
    label: 'Minimal navigation',
    section: 'themes',
    group: 'With every theme',
    figure: 'minimal-nav',
    help:
      'Shows Home, Feed and Library in SoundCloud’s header as icons and hides the upsells ' +
      'beside them. Works with every theme.'
  },

  // v0.7.x's "Custom Background" (its custombg plugin), done without touching SoundCloud's page:
  // one CSS layer under the page, drawn by `backgroundCss` in content-css.ts. `artwork` is the
  // track that is playing, `picture` one the user chose (stored by main/background.ts).
  'appearance.background': {
    kind: 'enum',
    default: 'none',
    options: ['none', 'artwork', 'picture'],
    label: 'Background',
    section: 'themes',
    drawnBy: 'background',
    help:
      'A picture behind SoundCloud’s page, blurred and faded into the page’s colour. The ' +
      'header, the player and your theme’s own panels stay as they are.'
  },
  'appearance.backgroundBlur': {
    kind: 'number',
    default: 24,
    min: 0,
    max: 40,
    step: 1,
    label: 'Blur',
    section: 'themes',
    drawnBy: 'background'
  },
  // 25% by default, measured: at 40% a light picture washed out the grey secondary text of the
  // darker themes (Nocturnal, PostMorphic) on SoundCloud's discover page.
  'appearance.backgroundStrength': {
    kind: 'number',
    default: 25,
    min: 5,
    max: 100,
    step: 5,
    label: 'Strength',
    section: 'themes',
    drawnBy: 'background',
    help: 'How much of the picture shows: a faint tint at 5%, full colour at 100%.'
  },

  // A live blur of what is behind the window, under every view (native/window-glass, CLAUDE.md
  // §17 "Glass"). Windows only: elsewhere the native layer does not exist.
  'appearance.glass': {
    kind: 'boolean',
    default: false,
    label: 'Glass',
    section: 'themes',
    group: 'With every theme',
    platforms: ['win32'],
    statusFrom: 'glass',
    help:
      'A live blur of whatever is behind the window, under SoundCloud and its bars, which ' +
      'show in their dark colours. Takes the place of the Background; needs Windows 11 and ' +
      'hardware acceleration.'
  },
  // 35% by default, the darkest tint at which a light wallpaper still visibly shows through while
  // SoundCloud's grey secondary text stays readable over a white one (checked by eye, 2026-11-10).
  'appearance.glassTint': {
    kind: 'number',
    default: 35,
    min: 0,
    max: 90,
    step: 5,
    unit: '%',
    slider: true,
    label: 'Glass tint',
    section: 'themes',
    group: 'With every theme',
    platforms: ['win32'],
    help: 'How dark the glass is: clear at 0%, nearly solid at 90%. Raise it over a bright desktop.'
  },

  // `string`, not `enum`, on purpose: `coerce` validates an enum against a fixed list, and a
  // theme id is a filename the user invents. Validation happens where it can be true — the
  // theme loader falls back to no theme when the selected file is gone.
  'appearance.theme': {
    kind: 'string',
    default: 'rezero',
    label: 'Theme',
    // Its own section, drawn by Themes.svelte rather than as a schema row: a theme is a
    // choice among files on disk, each with a description and swatches, not one dropdown.
    section: 'themes',
    drawnBy: 'themes',
    help: 'Restyles SoundCloud’s page. Add your own by putting a .css file in the themes folder.'
  },

  // The Re:Zero themes' tuning (src/shared/capsule.ts turns these into `--rz-*` variables). Read
  // only while one of those themes is on; every other theme ignores them.
  'appearance.capsuleAccent': {
    kind: 'enum',
    default: 'emilia',
    options: CAPSULE_ACCENT_OPTIONS,
    labels: CAPSULE_ACCENT_LABELS,
    label: 'Accent',
    section: 'themes',
    group: 'Capsule look',
    help: 'The colour of the glow, the progress line and every “on” button in the Re:Zero theme.'
  },
  'appearance.capsuleCustomAccent': {
    kind: 'string',
    default: '#b48cff',
    label: 'Your own accent colour',
    section: 'themes',
    group: 'Capsule look',
    help: 'A hex colour such as #ff3b5c, used when the accent is “Your own colour”.'
  },
  'appearance.capsuleBlur': {
    kind: 'number',
    default: 18,
    min: 0,
    max: 40,
    step: 1,
    unit: 'px',
    slider: true,
    label: 'Glass blur',
    section: 'themes',
    group: 'Capsule look',
    help: 'How frosted the glass panels are.'
  },
  'appearance.capsuleGlass': {
    kind: 'number',
    default: 55,
    min: 0,
    max: 75,
    step: 5,
    unit: '%',
    slider: true,
    label: 'Glass darkness',
    section: 'themes',
    group: 'Capsule look',
    help: 'Clear at 0%, nearly solid black at 75%. Raise it over a bright background.'
  },
  'appearance.capsuleRoundness': {
    kind: 'number',
    default: 65,
    min: 0,
    max: 100,
    step: 5,
    unit: '%',
    slider: true,
    label: 'Roundness',
    section: 'themes',
    group: 'Capsule look',
    help: 'Square at 0%; buttons and inputs are capsules at anything above.'
  },
  'appearance.capsuleGlow': {
    kind: 'number',
    default: 50,
    min: 0,
    max: 100,
    step: 5,
    unit: '%',
    slider: true,
    label: 'Glow',
    section: 'themes',
    group: 'Capsule look',
    help: 'The accent light on edges, the play button and the progress line.'
  },
  'appearance.capsuleAmbient': {
    kind: 'boolean',
    default: true,
    label: 'Moonlight behind the page',
    section: 'themes',
    group: 'Capsule look',
    help: 'Two faint pools of accent light in the corners of the black page.'
  },

  // Settings → Customize (src/shared/look.ts turns these into CSS and the views read the rest).
  // Groups must stay together: Colour, Text, Layout, SoundCloud's page, Motion, Pill player.
  'look.pageBackground': {
    kind: 'enum',
    default: 'black',
    options: ['black', 'tint', 'artwork', 'aurora'],
    labels: {
      black: 'Pure black',
      tint: 'Tinted with your colour',
      artwork: 'The artwork’s colours, fading down',
      aurora: 'Slow-moving aurora'
    },
    label: 'Page background',
    section: 'customize',
    group: 'Colour',
    help: 'What sits behind SoundCloud’s page. The artwork option follows each track, like Spotify.'
  },
  'look.frameColour': {
    kind: 'enum',
    default: 'black',
    options: ['black', 'tint', 'glow'],
    labels: {
      black: 'Black',
      tint: 'Tinted with your colour',
      glow: 'Black with a coloured glow'
    },
    label: 'Window frame',
    section: 'customize',
    group: 'Colour',
    help: 'The band around the page and the sidebar.'
  },
  'look.font': {
    kind: 'enum',
    default: 'system',
    options: ['system', 'rounded', 'geometric', 'serif', 'mono'],
    labels: {
      system: 'System',
      rounded: 'Rounded',
      geometric: 'Geometric',
      serif: 'Serif',
      mono: 'Monospace'
    },
    label: 'Font',
    section: 'customize',
    group: 'Text',
    help: 'For ReSound and SoundCloud’s page. Uses fonts already on your computer.'
  },
  'look.boldTitles': {
    kind: 'boolean',
    default: true,
    label: 'Bold titles',
    section: 'customize',
    group: 'Text',
    help: 'Heavier headings and track names, as in Spotify.'
  },
  'look.density': {
    kind: 'enum',
    default: 'comfortable',
    options: ['compact', 'comfortable', 'spacious'],
    labels: { compact: 'Compact', comfortable: 'Comfortable', spacious: 'Spacious' },
    label: 'Density',
    section: 'customize',
    group: 'Layout',
    help: 'How much room the sidebar’s entries take.'
  },
  'look.frameGap': {
    kind: 'number',
    default: 10,
    min: 0,
    max: 24,
    step: 2,
    unit: 'px',
    slider: true,
    label: 'Frame width',
    section: 'customize',
    group: 'Layout',
    help: 'The black band between the window’s edge and the page.'
  },
  'look.pageRadius': {
    kind: 'number',
    default: 22,
    min: 0,
    max: 36,
    step: 2,
    unit: 'px',
    slider: true,
    label: 'Page corners',
    section: 'customize',
    group: 'Layout',
    help: 'How round the corners of the page panel are.'
  },
  'look.sidebarSide': {
    kind: 'enum',
    default: 'left',
    options: ['left', 'right'],
    labels: { left: 'Left', right: 'Right' },
    label: 'Sidebar side',
    section: 'customize',
    group: 'Layout',
    help: 'Which side of the page the sidebar sits on.'
  },
  'look.sidebarHeadings': {
    kind: 'boolean',
    default: true,
    label: 'Sidebar headings',
    section: 'customize',
    group: 'Layout',
    help: '“Discover” and “Your library” above their pages.'
  },
  'look.sidebarBrand': {
    kind: 'boolean',
    default: true,
    label: 'Name at the top of the sidebar',
    section: 'customize',
    group: 'Layout',
    help: 'The moon and “#1 Skids ReSound”.'
  },
  'look.sidebarNowPlaying': {
    kind: 'boolean',
    default: true,
    label: 'Now playing in the sidebar',
    section: 'customize',
    group: 'Layout',
    help: 'The playing track at the foot of the sidebar, with its artwork.'
  },
  'look.tileRadius': {
    kind: 'number',
    default: 14,
    min: 0,
    max: 28,
    step: 2,
    unit: 'px',
    slider: true,
    label: 'Artwork corners',
    section: 'customize',
    group: 'SoundCloud’s page',
    help: 'How round the corners of every cover on the page are.'
  },
  'look.tileHover': {
    kind: 'enum',
    default: 'lift',
    options: ['lift', 'zoom', 'glow', 'none'],
    labels: { lift: 'Lift', zoom: 'Zoom in', glow: 'Glow', none: 'Nothing' },
    label: 'Pointing at a cover',
    section: 'customize',
    group: 'SoundCloud’s page',
    help: 'What a cover does when the pointer is over it.'
  },
  'look.artworkShadows': {
    kind: 'boolean',
    default: true,
    label: 'Shadows under covers',
    section: 'customize',
    group: 'SoundCloud’s page',
    help: 'A soft shadow that lifts each cover off the page.'
  },
  'look.playBar': {
    kind: 'enum',
    default: 'capsule',
    options: ['capsule', 'flat', 'minimal'],
    labels: {
      capsule: 'Floating capsule',
      flat: 'Flat bar',
      minimal: 'Minimal, no background'
    },
    label: 'Play bar',
    section: 'customize',
    group: 'SoundCloud’s page',
    help: 'How the bar at the bottom of the page is drawn.'
  },
  'look.progress': {
    kind: 'enum',
    default: 'regular',
    options: ['thin', 'regular', 'thick'],
    labels: { thin: 'Thin', regular: 'Regular', thick: 'Thick' },
    label: 'Progress line',
    section: 'customize',
    group: 'SoundCloud’s page',
    help: 'How thick the play bar’s progress line is.'
  },
  'look.scrollbar': {
    kind: 'enum',
    default: 'thin',
    options: ['thin', 'hidden', 'standard'],
    labels: {
      thin: 'Thin, in your colour',
      hidden: 'Hidden',
      standard: 'Standard'
    },
    label: 'Scrollbars',
    section: 'customize',
    group: 'SoundCloud’s page',
    help: 'Hidden scrollbars still scroll with the wheel and the keys.'
  },
  'look.hideSuggestions': {
    kind: 'boolean',
    default: false,
    label: 'Hide suggestions',
    section: 'customize',
    group: 'SoundCloud’s page',
    help: '“Who to follow” and the other suggestion panels beside the page.'
  },
  'look.accentLinks': {
    kind: 'boolean',
    default: false,
    label: 'Links in your colour',
    section: 'customize',
    group: 'SoundCloud’s page',
    help: 'Artist and track links take your colour when pointed at.'
  },
  'look.smoothScroll': {
    kind: 'boolean',
    default: true,
    label: 'Smooth scrolling',
    section: 'customize',
    group: 'SoundCloud’s page',
    help: 'Glides to links within the page instead of jumping.'
  },
  'look.motion': {
    kind: 'enum',
    default: 'full',
    options: ['full', 'gentle', 'off'],
    labels: { full: 'Full', gentle: 'Gentle', off: 'Off' },
    label: 'Animations',
    section: 'customize',
    group: 'Motion',
    help: 'Gentle keeps fades and drops movement; Off stops every animation.'
  },
  'look.speed': {
    kind: 'number',
    default: 100,
    min: 50,
    max: 200,
    step: 10,
    unit: '%',
    slider: true,
    label: 'Animation speed',
    section: 'customize',
    group: 'Motion',
    help: 'Above 100% is faster, below is slower.'
  },
  'look.curtain': {
    kind: 'enum',
    default: 'curtains',
    options: ['curtains', 'fade', 'iris', 'slide', 'zoom', 'blinds', 'none'],
    labels: {
      curtains: 'Stage curtains',
      fade: 'Fade to black',
      iris: 'Iris',
      slide: 'Slide down',
      zoom: 'Zoom',
      blinds: 'Blinds',
      none: 'None'
    },
    label: 'Opening and closing',
    section: 'customize',
    group: 'Motion',
    help: 'What plays over the window as it opens, folds into the pill or hides.'
  },
  'look.curtainColour': {
    kind: 'enum',
    default: 'accent',
    options: ['accent', 'black', 'artwork'],
    labels: { accent: 'Your colour', black: 'Black', artwork: 'The artwork' },
    label: 'Its colour',
    section: 'customize',
    group: 'Motion',
    help: 'The colour of the curtains, blinds or fade.'
  },
  'look.curtainMark': {
    kind: 'boolean',
    default: true,
    label: 'Moon in the middle',
    section: 'customize',
    group: 'Motion',
    help: 'ReSound’s moon, shown for a moment while the window is covered.'
  },
  'look.curtainPattern': {
    kind: 'enum',
    default: 'velvet',
    options: ['velvet', 'ice', 'flames', 'stars', 'roses', 'clockwork'],
    labels: {
      velvet: 'Velvet folds',
      ice: 'Ice crystals',
      flames: 'Flames',
      stars: 'Stars',
      roses: 'Roses',
      clockwork: 'Clockwork'
    },
    label: 'Curtain pattern',
    section: 'customize',
    group: 'Motion',
    help: 'What the stage curtains are made of.'
  },
  'look.sidebarIndicator': {
    kind: 'boolean',
    default: true,
    label: 'Sliding page marker',
    section: 'customize',
    group: 'Motion',
    help: 'The sidebar’s highlight slides to the page you open.'
  },
  'look.pressFeedback': {
    kind: 'boolean',
    default: true,
    label: 'Buttons bounce when pressed',
    section: 'customize',
    group: 'Motion',
    help: 'A small squeeze and a ripple on ReSound’s own buttons.'
  },
  'look.playingPulse': {
    kind: 'boolean',
    default: true,
    label: 'Glow while playing',
    section: 'customize',
    group: 'Motion',
    help: 'The play buttons breathe a soft glow while music plays.'
  },
  'look.equaliser': {
    kind: 'enum',
    default: 'bars',
    options: ['bars', 'wave', 'dots', 'off'],
    labels: { bars: 'Bouncing bars', wave: 'Wave', dots: 'Dots', off: 'None' },
    label: 'Playing indicator',
    section: 'customize',
    group: 'Motion',
    help: 'The little animation beside the playing track in the sidebar and the pill.'
  },
  'look.typewriter': {
    kind: 'boolean',
    default: false,
    label: 'Typewriter titles',
    section: 'customize',
    group: 'Motion',
    help: 'Each new track’s name types itself out in the pill and the sidebar.'
  },
  'pill.size': {
    kind: 'enum',
    default: 'regular',
    options: ['dot', 'compact', 'regular', 'large', 'free'],
    labels: {
      dot: 'Tiny dot',
      compact: 'Compact',
      regular: 'Regular',
      large: 'Large',
      free: 'Your own shape'
    },
    label: 'Size',
    section: 'pill',
    group: 'Size and shape',
    help: 'Tiny dot grows into the pill when you point at it. Your own shape is the width and height below, or whatever you stretch it to.'
  },
  'pill.width': {
    kind: 'number',
    default: 440,
    min: 64,
    max: 900,
    step: 4,
    slider: true,
    label: 'Width',
    section: 'pill',
    group: 'Size and shape',
    help: 'For Your own shape. Dragging the pill’s edges sets it too.'
  },
  'pill.height': {
    kind: 'number',
    default: 76,
    min: 56,
    max: 560,
    step: 4,
    slider: true,
    label: 'Height',
    section: 'pill',
    group: 'Size and shape',
    help: 'Taller than about 120 and the pill becomes a card, with room for lyrics and a visualizer.'
  },
  'pill.grips': {
    kind: 'boolean',
    default: true,
    label: 'Stretch by its edges',
    section: 'pill',
    group: 'Size and shape',
    help: 'Point at the pill and drag its top edge, sides or top corners to any shape.'
  },
  'pill.skin': {
    kind: 'enum',
    default: 'capsule',
    options: ['capsule', 'vinyl', 'cassette', 'walkman', 'crystal'],
    labels: {
      capsule: 'Capsule',
      vinyl: 'Vinyl record',
      cassette: 'Cassette tape',
      walkman: 'Walkman',
      crystal: 'Crystal'
    },
    label: 'Skin',
    section: 'pill',
    group: 'Size and shape',
    help: 'How the pill is drawn. Every skin has the same buttons.'
  },
  'pill.artShape': {
    kind: 'enum',
    default: 'circle',
    options: ['circle', 'rounded', 'square'],
    labels: { circle: 'Round, like a record', rounded: 'Rounded square', square: 'Square' },
    label: 'Artwork shape',
    section: 'pill',
    group: 'Size and shape',
    help: 'How the cover is cut on the pill.'
  },
  'pill.opacity': {
    kind: 'number',
    default: 100,
    min: 40,
    max: 100,
    step: 5,
    unit: '%',
    slider: true,
    label: 'Opacity',
    section: 'pill',
    group: 'Size and shape',
    help: 'Lower lets what is under the pill show through.'
  },
  'pill.colour': {
    kind: 'enum',
    default: 'accent',
    options: ['accent', 'artwork', 'glass', 'black'],
    labels: {
      accent: 'Your colour',
      artwork: 'The artwork’s colour',
      glass: 'Dark glass',
      black: 'Black'
    },
    label: 'Colour',
    section: 'pill',
    group: 'Look',
    help: 'The capsule’s own colour.'
  },
  'pill.glow': {
    kind: 'boolean',
    default: true,
    label: 'Glow around the pill',
    section: 'pill',
    group: 'Look',
    help: 'A soft halo in its colour.'
  },
  'pill.artSpin': {
    kind: 'boolean',
    default: true,
    label: 'Spin the record',
    section: 'pill',
    group: 'Look',
    help: 'The round cover turns slowly while music plays.'
  },
  'pill.entrance': {
    kind: 'enum',
    default: 'curtains',
    options: ['curtains', 'pop', 'slide', 'fade'],
    labels: { curtains: 'Curtains', pop: 'Pop', slide: 'Slide up', fade: 'Fade' },
    label: 'Appears with',
    section: 'pill',
    group: 'Look',
    help: 'The animation as the pill shows and hides.'
  },
  'pill.progress': {
    kind: 'enum',
    default: 'line',
    options: ['line', 'fill', 'off'],
    labels: { line: 'A line along the bottom', fill: 'The capsule fills up', off: 'None' },
    label: 'Progress',
    section: 'pill',
    group: 'Look',
    help: 'How the pill shows how far into the track you are.'
  },
  'pill.marquee': {
    kind: 'boolean',
    default: true,
    label: 'Scroll long titles',
    section: 'pill',
    group: 'Look',
    help: 'A title too long to fit slides along so all of it can be read.'
  },
  'pill.moodLight': {
    kind: 'boolean',
    default: false,
    label: 'Mood light',
    section: 'pill',
    group: 'Look',
    help: 'The pill’s glow pulses with the beat. Runs ReSound’s audio engine while it’s on.'
  },
  'pill.timerRing': {
    kind: 'boolean',
    default: true,
    label: 'Sleep timer ring',
    section: 'pill',
    group: 'Look',
    help: 'A ring around the cover counts down the sleep timer.'
  },
  'pill.time': {
    kind: 'boolean',
    default: true,
    label: 'Show the time',
    section: 'pill',
    group: 'What it shows',
    help: 'Time played and the track’s length, under the artist.'
  },
  'pill.lyrics': {
    kind: 'boolean',
    default: false,
    label: 'Lyrics in the pill',
    section: 'pill',
    group: 'What it shows',
    help: 'The line being sung, under the title; three lines on a card shape. Asks LRCLIB for the lyrics, like the lyrics pane.'
  },
  'pill.visualizer': {
    kind: 'enum',
    default: 'bars',
    options: ['off', 'bars', 'mirror', 'wave'],
    labels: { off: 'Off', bars: 'Bars', mirror: 'Mirrored bars', wave: 'Wave' },
    label: 'Visualizer',
    section: 'pill',
    group: 'What it shows',
    help: 'What is heard, drawn in the pill when it is shaped as a card. It listens only while it is on screen.'
  },
  'pill.actions': {
    kind: 'boolean',
    default: true,
    label: 'Quick buttons',
    section: 'pill',
    group: 'What it shows',
    help: 'Sleep, Same vibe, Copy link and Lyrics, on the pill when it is shaped as a card.'
  },
  'pill.peek': {
    kind: 'boolean',
    default: true,
    label: 'Card on hover',
    section: 'pill',
    group: 'What it shows',
    help: 'Point at the pill for a big cover, your recent tracks and a search box.'
  },
  'pill.volume': {
    kind: 'boolean',
    default: true,
    label: 'Scroll to change the volume',
    section: 'pill',
    group: 'How it behaves',
    help: 'Over the pill, the mouse wheel turns ReSound’s volume up and down.'
  },
  'pill.gestures': {
    kind: 'boolean',
    default: true,
    label: 'Swipe to skip',
    section: 'pill',
    group: 'How it behaves',
    help: 'Swipe sideways on a touchpad over the pill to skip back or forward.'
  },
  'pill.clickThrough': {
    kind: 'boolean',
    default: false,
    label: 'Clicks pass through',
    section: 'pill',
    group: 'How it behaves',
    help: 'The pill ignores the mouse, so it never blocks what’s under it. Turn it off from the tray.'
  },
  'pill.hideWhenIdle': {
    kind: 'boolean',
    default: false,
    label: 'Hide when nothing is playing',
    section: 'pill',
    group: 'How it behaves',
    help: 'The pill fades away while paused and comes back when music plays.'
  },
  'pill.snap': {
    kind: 'boolean',
    default: true,
    label: 'Snap to edges',
    section: 'pill',
    group: 'Placement',
    help: 'Let go near a screen edge or corner and the pill clicks into place. Hyprland only.'
  },
  'pill.rememberPosition': {
    kind: 'boolean',
    default: true,
    label: 'Remember where it was',
    section: 'pill',
    group: 'Placement',
    help: 'The pill comes back where you left it. Hyprland only.'
  },
  'pill.screen': {
    kind: 'enum',
    default: 'remember',
    options: ['remember', 'mouse'],
    labels: { remember: 'The one it was on', mouse: 'The one the mouse is on' },
    label: 'Screen',
    section: 'pill',
    group: 'Placement',
    help: 'Which screen the pill appears on. Hyprland only.'
  },
  'pill.hideOnWorkspaces': {
    kind: 'string',
    default: '',
    label: 'Hide on workspaces',
    section: 'pill',
    group: 'Placement',
    help: 'Workspace numbers or names, separated by commas, like 5, 6. Hyprland only.'
  },
  'look.wallpaper': {
    kind: 'enum',
    default: 'none',
    options: ['none', 'particles', 'rain', 'petals', 'snow', 'stars', 'fireflies', 'leaves'],
    labels: {
      none: 'None',
      particles: 'Floating particles',
      rain: 'Rain',
      petals: 'Cherry blossoms',
      snow: 'Snow',
      stars: 'Twinkling stars',
      fireflies: 'Fireflies',
      leaves: 'Autumn leaves'
    },
    label: 'Animated wallpaper',
    section: 'customize',
    group: 'Behind the page',
    help: 'Moves slowly behind SoundCloud’s page, in your colour.'
  },
  'look.seasonal': {
    kind: 'boolean',
    default: false,
    label: 'Change with the seasons',
    section: 'customize',
    group: 'Behind the page',
    help: 'Snow in winter, blossoms in spring, fireflies in summer and leaves in autumn.'
  },
  'look.dayNight': {
    kind: 'boolean',
    default: false,
    label: 'Switch looks by time of day',
    section: 'customize',
    group: 'Day and night',
    help: 'One look in the day and another at night, switched by itself.'
  },
  'look.dayLook': {
    kind: 'enum',
    default: 'green-room',
    options: [
      'moonlit',
      'green-room',
      'match-the-music',
      'neon',
      'crimson',
      'cosy',
      'minimal',
      'witch',
      'pack-emilia',
      'pack-rem',
      'pack-ram',
      'pack-beatrice',
      'pack-echidna',
      'pack-satella',
      'pack-puck',
      'pack-subaru'
    ],
    labels: {
      moonlit: 'Moonlit',
      'green-room': 'Green room',
      'match-the-music': 'Match the music',
      neon: 'Neon Rem',
      crimson: 'Return by Death',
      cosy: 'Candlelight',
      minimal: 'Minimal',
      witch: 'Witch’s shadow',
      'pack-emilia': 'Emilia pack',
      'pack-rem': 'Rem pack',
      'pack-ram': 'Ram pack',
      'pack-beatrice': 'Beatrice pack',
      'pack-echidna': 'Echidna pack',
      'pack-satella': 'Satella pack',
      'pack-puck': 'Puck pack',
      'pack-subaru': 'Subaru pack'
    },
    label: 'Day look',
    section: 'customize',
    group: 'Day and night',
    help: 'The look from morning until evening.'
  },
  'look.nightLook': {
    kind: 'enum',
    default: 'moonlit',
    options: [
      'moonlit',
      'green-room',
      'match-the-music',
      'neon',
      'crimson',
      'cosy',
      'minimal',
      'witch',
      'pack-emilia',
      'pack-rem',
      'pack-ram',
      'pack-beatrice',
      'pack-echidna',
      'pack-satella',
      'pack-puck',
      'pack-subaru'
    ],
    labels: {
      moonlit: 'Moonlit',
      'green-room': 'Green room',
      'match-the-music': 'Match the music',
      neon: 'Neon Rem',
      crimson: 'Return by Death',
      cosy: 'Candlelight',
      minimal: 'Minimal',
      witch: 'Witch’s shadow',
      'pack-emilia': 'Emilia pack',
      'pack-rem': 'Rem pack',
      'pack-ram': 'Ram pack',
      'pack-beatrice': 'Beatrice pack',
      'pack-echidna': 'Echidna pack',
      'pack-satella': 'Satella pack',
      'pack-puck': 'Puck pack',
      'pack-subaru': 'Subaru pack'
    },
    label: 'Night look',
    section: 'customize',
    group: 'Day and night',
    help: 'The look from evening until morning.'
  },
  'look.dayStarts': {
    kind: 'enum',
    default: '7',
    options: ['5', '6', '7', '8', '9'],
    labels: { '5': '5 am', '6': '6 am', '7': '7 am', '8': '8 am', '9': '9 am' },
    label: 'Day starts',
    section: 'customize',
    group: 'Day and night',
    help: 'When the day look comes on.'
  },
  'look.nightStarts': {
    kind: 'enum',
    default: '19',
    options: ['17', '18', '19', '20', '21', '22'],
    labels: {
      '17': '5 pm',
      '18': '6 pm',
      '19': '7 pm',
      '20': '8 pm',
      '21': '9 pm',
      '22': '10 pm'
    },
    label: 'Night starts',
    section: 'customize',
    group: 'Day and night',
    help: 'When the night look comes on.'
  },
  'look.moon': {
    kind: 'enum',
    default: 'moon',
    options: ['moon', 'crystal', 'flower', 'flame', 'star', 'custom'],
    labels: {
      moon: 'The moon',
      crystal: 'A crystal',
      flower: 'A flower',
      flame: 'A flame',
      star: 'A star',
      custom: 'Your own picture'
    },
    label: 'Icon',
    section: 'customize',
    group: 'Glass, icon and sounds',
    help: 'ReSound’s mark in the sidebar, the curtains and the pill. Choose your picture below.'
  },
  'look.liquidGlass': {
    kind: 'boolean',
    default: false,
    label: 'Liquid glass',
    section: 'customize',
    group: 'Glass, icon and sounds',
    help: 'Glass panels catch the light at their edges and bend what’s behind them.'
  },
  'look.glassSidebar': {
    kind: 'number',
    default: 88,
    min: 40,
    max: 100,
    step: 2,
    unit: '%',
    slider: true,
    label: 'Sidebar glass',
    section: 'customize',
    group: 'Glass, icon and sounds',
    help: 'How solid the sidebar’s glass is.'
  },
  'look.uiScale': {
    kind: 'number',
    default: 100,
    min: 90,
    max: 130,
    step: 5,
    unit: '%',
    slider: true,
    label: 'Text size',
    section: 'customize',
    group: 'Glass, icon and sounds',
    help: 'The size of ReSound’s own screens: Settings, the sidebar and the pill.'
  },
  'look.cursor': {
    kind: 'enum',
    default: 'system',
    options: ['system', 'dot', 'ring', 'moon'],
    labels: {
      system: 'Your system’s',
      dot: 'A glowing dot',
      ring: 'A ring',
      moon: 'A little moon'
    },
    label: 'Pointer',
    section: 'customize',
    group: 'Glass, icon and sounds',
    help: 'The mouse pointer over ReSound and SoundCloud’s page.'
  },
  'look.clickSounds': {
    kind: 'boolean',
    default: false,
    label: 'Click sounds',
    section: 'customize',
    group: 'Glass, icon and sounds',
    help: 'A soft tick when you press ReSound’s own buttons.'
  },
  'look.clickVolume': {
    kind: 'number',
    default: 40,
    min: 5,
    max: 100,
    step: 5,
    unit: '%',
    slider: true,
    label: 'Click volume',
    section: 'customize',
    group: 'Glass, icon and sounds',
    help: 'How loud the clicks are.'
  },
  'look.focusMode': {
    kind: 'boolean',
    default: false,
    label: 'Focus mode',
    section: 'customize',
    group: 'Focus',
    help: 'Dims everything but the player, opens the lyrics and slows the motion. Ctrl+Shift+M too.'
  },
  'look.exportColours': {
    kind: 'boolean',
    default: false,
    label: 'Share my colour with the desktop',
    section: 'customize',
    group: 'Your desktop',
    help: 'Writes your colour to ~/.config/resound/ for Hyprland, noctalia and other apps to read.'
  },

  // Sound (main/sound.ts): ReSound's own sound settings, applied through the audio engine (§21)
  // and the system mixer (main/playback.ts).
  'sound.levelling': {
    kind: 'boolean',
    default: false,
    label: 'Loudness levelling',
    section: 'sound',
    group: 'Loudness',
    help: 'Quiet and loud uploads play at about the same volume. Runs ReSound’s audio engine while it’s on.'
  },
  'sound.softFades': {
    kind: 'boolean',
    default: false,
    label: 'Soft fades between tracks',
    section: 'sound',
    group: 'Loudness',
    help: 'The sound dips and rises as one track gives way to the next, instead of cutting.'
  },
  'sound.eqPreset': {
    kind: 'enum',
    default: 'off',
    options: ['off', 'bass', 'vocal', 'treble', 'night', 'lofi', 'acoustic', 'electronic'],
    labels: {
      off: 'Off',
      bass: 'Bass boost',
      vocal: 'Vocals',
      treble: 'Treble boost',
      night: 'Night (quieter highs and lows)',
      lofi: 'Lo-fi',
      acoustic: 'Acoustic',
      electronic: 'Electronic'
    },
    label: 'Equaliser preset',
    section: 'sound',
    group: 'Equaliser',
    help: 'A quick sound shape, on top of the Equaliser plugin if it’s on.'
  },
  'sound.perOutput': {
    kind: 'boolean',
    default: false,
    label: 'Remember the preset for each output',
    section: 'sound',
    group: 'Equaliser',
    help: 'Headphones and speakers each keep their own preset, switched when the output changes. Linux only.'
  },
  'sound.nightVolume': {
    kind: 'boolean',
    default: false,
    label: 'Quieter at night',
    section: 'sound',
    group: 'Night volume',
    help: 'ReSound turns itself down to the level below at night.'
  },
  'sound.nightLevel': {
    kind: 'number',
    default: 50,
    min: 10,
    max: 100,
    step: 5,
    unit: '%',
    slider: true,
    label: 'Night volume',
    section: 'sound',
    group: 'Night volume',
    help: 'ReSound’s volume at night.'
  },
  'sound.nightFrom': {
    kind: 'enum',
    default: '22',
    options: ['20', '21', '22', '23', '0'],
    labels: { '20': '8 pm', '21': '9 pm', '22': '10 pm', '23': '11 pm', '0': 'Midnight' },
    label: 'Night starts',
    section: 'sound',
    group: 'Night volume',
    help: 'When ReSound turns itself down.'
  },
  'sound.nightUntil': {
    kind: 'enum',
    default: '7',
    options: ['5', '6', '7', '8', '9'],
    labels: { '5': '5 am', '6': '6 am', '7': '7 am', '8': '8 am', '9': '9 am' },
    label: 'Night ends',
    section: 'sound',
    group: 'Night volume',
    help: 'When it goes back to your own volume.'
  },
  'sound.sleepFade': {
    kind: 'boolean',
    default: true,
    label: 'Fade out before the sleep timer',
    section: 'sound',
    group: 'Sleep timer',
    help: 'The last minute fades down instead of stopping dead.'
  },

  // Your listening (main/listening.ts): kept on this computer only.
  'listening.keepHistory': {
    kind: 'boolean',
    default: true,
    label: 'Keep my listening history',
    section: 'listening',
    group: 'Keeping track',
    help: 'What you play is kept on this computer only, for the stats, Wrapped and achievements.'
  },
  'listening.achievementNotifications': {
    kind: 'boolean',
    default: true,
    label: 'Tell me when I earn an achievement',
    section: 'listening',
    group: 'Keeping track',
    help: 'A notification for each new badge.'
  },
  'listening.returnByDeath': {
    kind: 'boolean',
    default: true,
    label: 'Return by Death',
    section: 'listening',
    group: 'Keeping track',
    help: 'Go back the moment a track starts and see what happens.'
  },

  'discord.enabled': {
    kind: 'boolean',
    default: true,
    label: 'Discord Rich Presence',
    section: 'discord',
    statusFrom: 'discord',
    help:
      'Shows the track you’re playing on your Discord profile. Needs the Discord app ' +
      'running on this computer.'
  },
  'discord.showWhenPaused': {
    kind: 'boolean',
    default: false,
    label: 'Keep showing presence while paused',
    section: 'discord',
    help: 'Leaves the track on your Discord profile while it’s paused. When it’s off, it clears as soon as you pause.'
  },
  'discord.showProgress': {
    kind: 'boolean',
    default: true,
    label: 'Show the progress bar',
    section: 'discord',
    help: 'How far into the track you are, under the title.'
  },
  'discord.buttons': {
    kind: 'enum',
    default: 'both',
    options: ['both', 'track', 'none'],
    labels: {
      both: 'Both: the track and the app',
      track: 'Listen on SoundCloud only',
      none: 'No buttons'
    },
    label: 'Buttons on the card',
    section: 'discord',
    help: 'What friends can click on your profile.'
  },
  'discord.showLogo': {
    kind: 'boolean',
    default: true,
    label: 'ReSound’s badge on the cover',
    section: 'discord',
    help: 'The small icon in the corner of the artwork.'
  },

  // Shortcuts (main/shortcuts.ts). The playback and volume keys reach SoundCloud the way the
  // keyboard's media keys do, through the system's media controls (main/playback.ts): nothing is
  // typed into SoundCloud's page. They start with no keys, since the media keys already work. Each
  // has an "Also in other apps" switch, on by default, because reaching SoundCloud from a game or
  // another window is what they are for (#127). Windows and Linux only: there is no macOS build.
  'shortcuts.playPause': {
    kind: 'keys',
    default: '',
    anywhere: 'shortcuts.playPause.anywhere',
    label: 'Play or pause',
    section: 'shortcuts',
    group: 'Playback',
    platforms: ['win32', 'linux'],
    statusFrom: 'playback',
    help: 'Plays or pauses what SoundCloud is playing.'
  },
  'shortcuts.playPause.anywhere': {
    kind: 'boolean',
    default: true,
    label: 'Play or pause from other apps',
    section: 'shortcuts',
    platforms: ['win32', 'linux'],
    drawnBy: 'keys'
  },
  'shortcuts.nextTrack': {
    kind: 'keys',
    default: '',
    anywhere: 'shortcuts.nextTrack.anywhere',
    label: 'Next track',
    section: 'shortcuts',
    group: 'Playback',
    platforms: ['win32', 'linux'],
    help: 'Skips to the next track, as SoundCloud’s own button does.'
  },
  'shortcuts.nextTrack.anywhere': {
    kind: 'boolean',
    default: true,
    label: 'Next track from other apps',
    section: 'shortcuts',
    platforms: ['win32', 'linux'],
    drawnBy: 'keys'
  },
  'shortcuts.previousTrack': {
    kind: 'keys',
    default: '',
    anywhere: 'shortcuts.previousTrack.anywhere',
    label: 'Previous track',
    section: 'shortcuts',
    group: 'Playback',
    platforms: ['win32', 'linux'],
    help: 'Goes back a track, as SoundCloud’s own button does.'
  },
  'shortcuts.previousTrack.anywhere': {
    kind: 'boolean',
    default: true,
    label: 'Previous track from other apps',
    section: 'shortcuts',
    platforms: ['win32', 'linux'],
    drawnBy: 'keys'
  },
  // ReSound's own volume in the system mixer: SoundCloud's slider is in its page, which
  // nothing may touch.
  'shortcuts.volumeUp': {
    kind: 'keys',
    default: '',
    anywhere: 'shortcuts.volumeUp.anywhere',
    label: 'Volume up',
    section: 'shortcuts',
    group: 'Volume',
    platforms: ['win32', 'linux'],
    statusFrom: 'volume',
    help: 'Turns ReSound up by 5% in your system’s volume mixer.'
  },
  'shortcuts.volumeUp.anywhere': {
    kind: 'boolean',
    default: true,
    label: 'Volume up from other apps',
    section: 'shortcuts',
    platforms: ['win32', 'linux'],
    drawnBy: 'keys'
  },
  'shortcuts.volumeDown': {
    kind: 'keys',
    default: '',
    anywhere: 'shortcuts.volumeDown.anywhere',
    label: 'Volume down',
    section: 'shortcuts',
    group: 'Volume',
    platforms: ['win32', 'linux'],
    help: 'Turns ReSound down by 5% in your system’s volume mixer.'
  },
  'shortcuts.volumeDown.anywhere': {
    kind: 'boolean',
    default: true,
    label: 'Volume down from other apps',
    section: 'shortcuts',
    platforms: ['win32', 'linux'],
    drawnBy: 'keys'
  },
  'shortcuts.mute': {
    kind: 'keys',
    default: '',
    anywhere: 'shortcuts.mute.anywhere',
    label: 'Mute',
    section: 'shortcuts',
    group: 'Volume',
    platforms: ['win32', 'linux'],
    help: 'Mutes ReSound, or unmutes it. Other apps keep their sound.'
  },
  'shortcuts.mute.anywhere': {
    kind: 'boolean',
    default: true,
    label: 'Mute from other apps',
    section: 'shortcuts',
    platforms: ['win32', 'linux'],
    drawnBy: 'keys'
  },
  // The window's own keys, only while it is in front: read in `before-input-event`, before any
  // page sees them (main/shortcuts.ts).
  'shortcuts.reload': {
    kind: 'keys',
    default: 'CommandOrControl+R F5',
    label: 'Reload SoundCloud',
    section: 'shortcuts',
    group: 'SoundCloud’s page',
    help: 'Loads SoundCloud’s page again.'
  },
  // ⌘[ and ⌘] beside Alt+arrows: Safari's and Chrome's back and forward on a Mac.
  'shortcuts.back': {
    kind: 'keys',
    default: 'Alt+Left CommandOrControl+[',
    label: 'Back',
    section: 'shortcuts',
    group: 'SoundCloud’s page',
    help: 'Goes back a page, like the arrow in the top bar.'
  },
  'shortcuts.forward': {
    kind: 'keys',
    default: 'Alt+Right CommandOrControl+]',
    label: 'Forward',
    section: 'shortcuts',
    group: 'SoundCloud’s page',
    help: 'Goes forward a page again.'
  },
  'shortcuts.zoomIn': {
    kind: 'keys',
    default: 'CommandOrControl+= CommandOrControl+numadd',
    label: 'Zoom in',
    section: 'shortcuts',
    group: 'SoundCloud’s page',
    help: 'Makes SoundCloud’s page bigger, one step at a time, as in a browser. It changes Zoom in Appearance.'
  },
  'shortcuts.zoomOut': {
    kind: 'keys',
    default: 'CommandOrControl+- CommandOrControl+numsub',
    label: 'Zoom out',
    section: 'shortcuts',
    group: 'SoundCloud’s page',
    help: 'Makes SoundCloud’s page smaller.'
  },
  'shortcuts.zoomReset': {
    kind: 'keys',
    default: 'CommandOrControl+0 CommandOrControl+num0',
    label: 'Actual size',
    section: 'shortcuts',
    group: 'SoundCloud’s page',
    help: 'Puts SoundCloud’s page back to 100%.'
  },
  // ↓ for the next preset and ↑ for the one before, as in the showcase and the view of its own.
  'shortcuts.backdropNextPreset': {
    kind: 'keys',
    default: 'CommandOrControl+Alt+Down',
    label: 'Next preset behind the page',
    section: 'shortcuts',
    group: 'Visualizer',
    help: 'Moves MilkDrop behind the page on to another preset, and shows its name.'
  },
  'shortcuts.backdropPreviousPreset': {
    kind: 'keys',
    default: 'CommandOrControl+Alt+Up',
    label: 'Previous preset behind the page',
    section: 'shortcuts',
    group: 'Visualizer',
    help: 'Goes back to the preset before.'
  },
  'shortcuts.backdropLikePreset': {
    kind: 'keys',
    // Not Ctrl+Alt+L: on Windows AltGr is Ctrl+Alt, so that is how a Polish keyboard types ł, and
    // it locks the screen on several Linux desktops.
    default: 'CommandOrControl+Shift+L',
    label: 'Like the preset behind the page',
    section: 'shortcuts',
    group: 'Visualizer',
    help: 'Likes the preset showing, or unlikes it. "Liked only" in the Visualizer plays just those.'
  },
  'shortcuts.focusNext': {
    kind: 'keys',
    default: 'F6',
    label: 'Next part of the window',
    section: 'shortcuts',
    group: 'Moving around',
    help: 'Moves the keyboard from the top bar to SoundCloud’s page, then the lyrics pane and the player buttons when they’re open.'
  },
  'shortcuts.focusPrevious': {
    kind: 'keys',
    default: 'Shift+F6',
    label: 'Previous part of the window',
    section: 'shortcuts',
    group: 'Moving around',
    help: 'The same parts of the window, the other way round.'
  },
  'shortcuts.openSettings': {
    kind: 'keys',
    default: 'CommandOrControl+,',
    label: 'Open or close Settings',
    section: 'shortcuts',
    group: 'Settings',
    help: 'From anywhere in the window, as in most apps.'
  },
  'shortcuts.searchSettings': {
    kind: 'keys',
    default: 'CommandOrControl+F',
    label: 'Search settings',
    section: 'shortcuts',
    group: 'Settings',
    help: 'Finds a setting by its name or what it does. Works while Settings is open.'
  },
  'shortcuts.togglePill': {
    kind: 'keys',
    default: 'CommandOrControl+Shift+P',
    label: 'Fold into the pill, or open the window',
    section: 'shortcuts',
    group: 'Pill player',
    help: 'Switches between the full window and the floating pill.'
  },
  'shortcuts.pillClickThrough': {
    kind: 'keys',
    default: '',
    label: 'Clicks pass through the pill, or not',
    section: 'shortcuts',
    group: 'Pill player',
    help: 'The pill ignores the mouse until you press it again.'
  },
  'shortcuts.commandPalette': {
    kind: 'keys',
    default: 'CommandOrControl+K',
    label: 'Command palette',
    section: 'shortcuts',
    group: 'Quick actions',
    help: 'Jump to any page, look, setting or action by typing.'
  },
  'shortcuts.focusMode': {
    kind: 'keys',
    default: 'CommandOrControl+Shift+M',
    label: 'Focus mode',
    section: 'shortcuts',
    group: 'Quick actions',
    help: 'Dims everything but the player and opens the lyrics.'
  },
  'shortcuts.copyLink': {
    kind: 'keys',
    default: '',
    label: 'Copy the track’s link',
    section: 'shortcuts',
    group: 'Quick actions',
    help: 'Copies the playing track’s SoundCloud link.'
  },
  'shortcuts.copyLinkAtTime': {
    kind: 'keys',
    default: '',
    label: 'Copy the link at this moment',
    section: 'shortcuts',
    group: 'Quick actions',
    help: 'A link that starts the track where you are now.'
  },
  'shortcuts.sameVibe': {
    kind: 'keys',
    default: '',
    label: 'Same vibe radio',
    section: 'shortcuts',
    group: 'Quick actions',
    help: 'Opens SoundCloud’s station of tracks like the playing one.'
  },

  // On by default, unlike the filter-list blocker below. This one is a single request to a
  // single known endpoint — it needs no engine, no downloaded list and no network fetch, and
  // it cannot touch sign-in or playback. Blocking it lands on a path SoundCloud's own client
  // already handles: its `parse()` returns `{ is_malformed: true }` when the response has no
  // `promoted` key.
  'advanced.blockAudioAds': {
    kind: 'boolean',
    default: true,
    label: 'Skip the audio ads between tracks',
    section: 'advanced',
    group: 'Ad blocking',
    help:
      'Stops the audio ads between tracks from loading; one already playing finishes. ' +
      'Works without the blocker below.'
  },

  // Off by default, deliberately. v0.7.x fetched 14 filter lists at every launch inside a
  // `dom-ready` handler with no `await` and no `catch`, so whether blocking was active varied
  // run to run — which is why the sign-in reports could not be reproduced. v2 ships a
  // prebuilt engine and never filters SoundCloud's own hosts, but the sign-in cluster is
  // still open, so this stays opt-in until it is closed.
  'advanced.adBlocker': {
    kind: 'boolean',
    default: false,
    label: 'Block other ads and trackers',
    section: 'advanced',
    group: 'Ad blocking',
    // `reload`, unlike the audio-ad setting above. This one governs scripts rather than one
    // endpoint: switching it ON cannot unload trackers the page has already run, and
    // switching it OFF cannot fetch back what was blocked earlier in the document's life —
    // so a page that loaded while blocking was on stays degraded until it is reloaded. That
    // OFF direction is the one users hit, because turning the blocker off is exactly what
    // someone does when a page looks broken.
    applies: 'reload',
    help:
      'Blocks display ads and tracking scripts. Sign-in, SoundCloud’s bot check and ' +
      'playback are never blocked.'
  },

  'advanced.hardwareAcceleration': {
    kind: 'boolean',
    default: true,
    label: 'Hardware acceleration',
    section: 'advanced',
    group: 'Performance',
    applies: 'restart',
    help:
      'Lets the graphics card draw the window; Glass and MilkDrop need it. Turn it off only ' +
      'if the window flickers or stays blank.'
  }
} as const satisfies Record<string, SettingDef>

export type SettingKey = keyof typeof SETTINGS

/*
 * ─────────────────────────────────────────────────────────────────────────────
 * You do not need to read or change anything below to add a setting.
 * Add an entry to SETTINGS above and you are done — the type, the settings form
 * and the validation all follow automatically.
 *
 * The two types below are what makes that true. They are the only clever code in
 * this file, and they are worth it: the alternative is hand-writing the `Settings`
 * type as well, which means every new setting is two edits in two places that can
 * drift apart. Avoiding exactly that is why this file exists — v0.7.x defined each
 * setting in four places and they did drift.
 * ─────────────────────────────────────────────────────────────────────────────
 */

/**
 * Maps one schema entry to the type of its value:
 *   { kind: 'boolean' }                      -> boolean
 *   { kind: 'number' }                       -> number
 *   { kind: 'enum', options: ['a', 'b'] }    -> 'a' | 'b'
 *   { kind: 'string' }                       -> string
 *   { kind: 'keys' }                         -> string
 */
type ValueOf<Def> = Def extends { kind: 'boolean' }
  ? boolean
  : Def extends { kind: 'number' }
    ? number
    : Def extends { kind: 'enum'; options: readonly (infer Option)[] }
      ? Option
      : Def extends { kind: 'string' | 'keys' }
        ? string
        : never

/**
 * The settings object, with one correctly-typed property per entry in SETTINGS.
 * `-readonly` strips the `as const` readonly markers so settings stay assignable.
 */
export type Settings = {
  -readonly [K in SettingKey]: ValueOf<(typeof SETTINGS)[K]>
}

export const SETTING_KEYS = Object.keys(SETTINGS) as SettingKey[]

export function defaults(): Settings {
  const out = {} as Record<string, unknown>
  for (const key of SETTING_KEYS) out[key] = SETTINGS[key].default
  return out as Settings
}

/**
 * Coerce an untrusted value to a valid one for `key`, falling back to the default.
 * Used on both sides of IPC — the renderer must not be trusted to have validated,
 * and a hand-edited config file must not be able to poison the app.
 */
export function coerce<K extends SettingKey>(key: K, value: unknown): Settings[K] {
  const def: SettingDef = SETTINGS[key]

  switch (def.kind) {
    case 'boolean':
      return (typeof value === 'boolean' ? value : def.default) as Settings[K]

    case 'number': {
      const n = typeof value === 'number' && Number.isFinite(value) ? value : def.default
      return Math.min(def.max, Math.max(def.min, n)) as Settings[K]
    }

    case 'enum':
      return (
        typeof value === 'string' && def.options.includes(value) ? value : def.default
      ) as Settings[K]

    case 'string':
      return (typeof value === 'string' ? value : def.default) as Settings[K]

    case 'keys': {
      // '' is a choice (no keys); a string with nothing usable in it is not, so it gets the default.
      if (typeof value !== 'string') return def.default as Settings[K]
      const keys = parseKeys(value)
      return (
        keys.length > 0 || value.trim() === '' ? joinKeys(keys) : def.default
      ) as Settings[K]
    }
  }
}

export function coerceAll(input: Partial<Record<string, unknown>>): Settings {
  const out = {} as Record<string, unknown>
  for (const key of SETTING_KEYS) out[key] = coerce(key, input[key])
  return out as Settings
}

/** The version `upgradeValues` brings stored settings up to. */
export const SETTINGS_VERSION = 4

/**
 * Carry stored values forward from an older settings version, one step per version, oldest
 * first. Pure, so every step is tested; the store calls it once, then saves the result with
 * the new version so it never runs twice.
 *
 * 1 -> 2 (2026-10-27): Minimal navigation stopped being a theme and became a switch that works
 * with any theme. Someone who had chosen it as their theme gets no theme plus the switch on,
 * which is exactly the page they had.
 *
 * 2 -> 3 (2026-12-14): ReSound's capsule look became the app's own look. A profile on one of the
 * themes it inherited from BetterSoundCloud, or on none, moves onto it once; a theme of the
 * user's own stays. Every other theme is still in Settings → Themes.
 */
export function upgradeValues(
  from: number,
  values: Partial<Record<string, unknown>>
): Partial<Record<string, unknown>> {
  const next = { ...values }
  if (from < 2 && next['appearance.theme'] === 'minimal-nav') {
    next['appearance.theme'] = 'vanilla'
    next['appearance.minimalNavigation'] = true
  }
  const inherited = [
    'vanilla',
    'nocturnal',
    'darkcloud',
    'glassmorphism',
    'hover',
    'postmorphic'
  ]
  const theme = next['appearance.theme']
  if (
    from < 3 &&
    (theme === undefined || (typeof theme === 'string' && inherited.includes(theme)))
  ) {
    next['appearance.theme'] = 'rezero'
  }
  // 4: ReSound updates from its own releases. Before that every copy was kept from updating
  // (the only feed was BetterSoundCloud's) and the switch defaulted to off, so it is turned on
  // once; anyone who turns it off again keeps it off.
  if (from < 4 && next['general.checkForUpdates'] === false) {
    next['general.checkForUpdates'] = true
  }
  return next
}

export function isSettingKey(value: unknown): value is SettingKey {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(SETTINGS, value)
}
