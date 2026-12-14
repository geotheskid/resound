# #1 Skids ReSound

A Linux SoundCloud client in pitch black and frosted glass, with capsule-shaped controls and a
Re:Zero-inspired accent. It is a fork of
[BetterSoundCloud](https://github.com/AlirezaKJ/BetterSoundCloud) (MIT), so all of its features
come with it: Widevine playback, ad blocking, synced lyrics, the full-screen showcase, the
Visualizer (with MilkDrop), the Equaliser, Pitch, Discord Rich Presence, Last.fm, shortcuts, the
tray and themes and plugins of your own.

## What ReSound adds

- **0.11.0, sixty more**: Settings → Your listening (Wrapped, history, stars, notes, folders,
  achievements, pinned pages, hidden artists, all kept on this computer); a command palette on
  Ctrl+K; Settings → Sound (loudness levelling, soft fades, equaliser presets, per-output
  presets, a quieter night, a fading sleep timer); eight character packs; curtain patterns; live
  and seasonal wallpapers; day and night looks; your own icon; pill skins, a tiny dot size, a hover
  card, lyrics, mood light and click-through; pill placement through Hyprland (snap, remember,
  screen under the mouse, hide on workspaces); start at login, quiet in Do Not Disturb and a
  battery saver. The full list is in CHANGELOG.md.
- **Customize** (Settings → Customize, 0.10.0): eight one-click looks, then every part of the
  look on its own. Page background (black, tinted, the cover's colours or an aurora), the window
  frame, the font, density, frame width, corners, the sidebar's side, cover corners and hover,
  the play bar, scrollbars, and motion: full, gentle or off, at 50 to 200% speed, with seven ways
  to open and close the window. The pill player has its own: size, colour, opacity, cover shape,
  a spinning record, progress, time, scrolling titles, its entrance, glow, scroll-wheel volume and
  hiding while paused. "Match the artwork" makes the playing cover's colour your colour.
- **A sidebar of its own**: a pill of dark glass at the left with Home, Feed, Search, Charts,
  Library, Likes, Playlists, Albums, Following and History. The page you are on glows in your
  accent. Lyrics, Showcase and Settings sit at the bottom, with a now-playing capsule. Settings →
  Appearance → Sidebar: icons and names, icons only, or off. SoundCloud's logo and header links are
  gone; its header and player bar are floating glass pills; its banners, app ads, upsells and footer
  are hidden.

- **Re:Zero — Witch's Night**, the default theme. The page is pitch black with two faint pools of
  accent light. Panels, menus and the queue are frosted glass with a lit edge. Buttons, tags, search
  and inputs are capsules. The play bar is a floating glass capsule, and the progress line is a
  glowing accent thread. The play buttons are round, solid and glowing. Our own bar and Settings
  follow the theme too.
- **Capsule look** (Settings → Themes) tunes it live, with no restart:
  - **Accent**: Emilia (silver violet), Rem (sky blue), Ram (blossom pink), Beatrice (candle
    gold), Satella (shadow violet), Return by Death (crimson), Echidna (snow white), or a hex
    colour of your own.
  - **Glass blur**, **Glass darkness**, **Roundness** (square to full capsules) and **Glow**.
  - **Moonlight behind the page**, on or off.
  - For artwork behind the glass, turn on **Background → Artwork** in the same section.
- **Sleep timer** (Settings → General, or the tray menu): pauses after 15 minutes to 2 hours, or
  at the end of the current track. It is reset to Off on quit.
- A new icon, and its own name and profile (`~/.config/ReSound`). It does not share a sign-in
  with BetterSoundCloud and runs beside it without a clash.
- **Updates come from [geotheskid/resound](https://github.com/geotheskid/resound/releases)**,
  never BetterSoundCloud's feed. The installed AppImage downloads a new release in the background
  and installs it when you quit (Settings → General → **Update automatically**).

## The pill player

ReSound starts as a **pill**: one solid capsule in your accent colour that floats over every app,
on every workspace. It shows the track (artwork spinning while it plays) with previous,
play/pause and next. Drag it anywhere by its body.

- **≡** (the round button at its right end): its curtains close, then the full window opens with
  its own curtains parting.
- **Right-click** the pill for Open, **Hide** (the tray icon, or launching ReSound again, brings
  it back) and **Quit**.

In the full window, **Pill player** in the sidebar, the minimize button and the close button
all fold the window back into the pill. The curtains close over it first, and the music keeps
playing. To start with the full window instead, set Settings → General → **On launch, show** to
_The full window_. In that mode minimize and close keep their usual meaning, still with curtains.

## The capsule look

Everything is a capsule or a rounded panel on black:

- The window has rounded corners.
- SoundCloud's page, Settings and the setup screens float as rounded panels in a 10px black frame.
- The sidebar is a tall pill.
- The search bar, play bar, buttons and filters are pills.

It is the app's own look: profiles on an older theme are moved onto it once, and the setup
screens ask for your colour instead of a theme. The other themes are still in Settings → Themes.

On narrow windows SoundCloud's page zooms out by itself, and the sidebar shrinks to icons, so
nothing is cut off and the window buttons stay in view. Where SoundCloud's right-hand column would
only hold its app ad, the page takes that room instead.

### Hyprland

The installer doesn't touch your compositor. These rules are in
`~/.config/hypr/config/windowrules.lua`:

- The pill floats, is pinned, takes no focus, has no border, shadow or blur, and sits at the bottom
  centre.
- The full window floats, centred, at up to 1440×900.

The coloured window border was turned off (`border_size = 0`) in `decorations.lua`. A backup of
each file sits beside it.

## Build and install

```bash
npm install
npm run dist:linux        # or: npx electron-vite build && npx electron-builder --linux AppImage
./install-resound.sh      # app-menu entry + icon, for your user only
```

`./install-resound.sh --uninstall` removes it.

The installer installs the AppImage itself, which is what lets it update itself. That needs FUSE 2
(`sudo pacman -S fuse2` on Arch); without it the installer unpacks the app instead, and that copy
can't update itself.

## Releasing an update

1. Raise `version` in `package.json` (and `package-lock.json`: `npm install --package-lock-only`)
   and add its entry at the top of `CHANGELOG.md`.
2. Commit, push, then tag and push the tag:

```bash
git tag -a v0.9.3 -m "ReSound 0.9.3" && git push origin v0.9.3
```

GitHub Actions (`.github/workflows/release.yml`) checks, tests and builds the AppImage and
publishes the release with its `latest-linux.yml`. Installed copies check for it 10 seconds after
starting and every 12 hours after that.

To run without installing:

```bash
env -u CHROME_DESKTOP ./release/ReSound-*-linux-x86_64.AppImage
```

## Make your own variant

Settings → Themes → pick Re:Zero → **Make an editable copy** → **Open file**. Every colour, blur
and radius is a `--rz-*` variable at the top of the file. The Capsule look settings apply to any
theme whose id is `rezero` or starts with `rezero-`, so you can save your copy as
`rezero-mine.css`.

## Caveats

- **Protected (DRM) tracks** need a VMP-signed build. Linux Widevine normally plays without one, but
  if some tracks grey out and skip, see BetterSoundCloud's CONTRIBUTING.md on VMP signing.
- The theme restyles SoundCloud's page with CSS only. If SoundCloud renames its classes, a rule
  stops matching and that part falls back to SoundCloud's own look. Nothing breaks.
