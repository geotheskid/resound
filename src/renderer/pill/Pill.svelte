<script lang="ts">
  import { onMount } from 'svelte'
  import { fade, fly, scale } from 'svelte/transition'
  import { cubicOut } from 'svelte/easing'
  import type { NowPlaying } from '@shared/now-playing'
  import type { Settings } from '@shared/settings-schema'
  import { formatClock } from '@shared/showcase'
  import { motionMs } from '@shared/look'
  import { lyricClock } from '@shared/lyric-clock'
  import type { LyricsState } from '@shared/lyrics'
  import type { ListeningView } from '@shared/listening'
  import { markPath } from '@shared/look-extras'
  import { tickOnPress } from '../lib/clicks'
  import { startFrameClock } from '../lib/frame-clock'
  import { drawNowPlayingCard } from './card'
  import PillVisualizer from './PillVisualizer.svelte'

  /*
   * The pill player: one capsule floating over every app. It shows what SoundCloud is playing and
   * presses the same media controls as the tray. Everything about it is in Settings → Customize →
   * Pill player, and the right-click menu has the common ones. It appears and goes with the
   * entrance chosen there (curtains by default), whether it is folding away or opening the window.
   */

  let nowPlaying = $state<NowPlaying | null>(null)
  let values = $state<Settings | null>(null)
  let artworkColour = $state<string | null>(null)
  // 'closed' -> 'opening' -> 'open' -> 'closing' -> 'closed'
  let stage = $state<'closed' | 'opening' | 'open' | 'closing'>('closed')
  let afterClose: (() => void) | null = null
  let timer: ReturnType<typeof setTimeout> | null = null
  let volume = $state<{ level: number; muted: boolean } | null>(null)
  let volumeTimer: ReturnType<typeof setTimeout> | null = null
  let lastWheel = 0
  let titleBox = $state<HTMLElement | null>(null)
  let titleText = $state<HTMLElement | null>(null)
  let overflow = $state(0)

  const systemReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const look = $derived({
    motion: systemReduced ? ('off' as const) : (values?.['look.motion'] ?? 'full'),
    speed: values?.['look.speed'] ?? 100
  })
  const ms = (base: number): number => motionMs(base, look)

  const size = $derived(values?.['pill.size'] ?? 'regular')
  // 0.11.0: the pointer over the pill, its card, the dot opening, and the rest.
  let hover = $state(false)
  let peek = $state(false)
  let hoverTimer: ReturnType<typeof setTimeout> | null = null
  let leaveTimer: ReturnType<typeof setTimeout> | null = null
  let windowHeight = $state(window.innerHeight)
  let windowWidth = $state(window.innerWidth)

  // ── Your own shape (0.13.0) ────────────────────────────────────────────────────────────
  // `pill.size` = `free`: the capsule is `pill.width` × `pill.height`, or what a grip is being
  // dragged to, never more than the window has room for (main resizes it a moment behind).
  const free = $derived(size === 'free')
  let stretch = $state<{ width: number; height: number } | null>(null)
  const capW = $derived(
    Math.round(
      Math.max(64, Math.min(stretch?.width ?? values?.['pill.width'] ?? 440, windowWidth - 32))
    )
  )
  const capH = $derived(
    Math.round(
      Math.max(
        56,
        Math.min(stretch?.height ?? values?.['pill.height'] ?? 76, windowHeight - 32)
      )
    )
  )
  /**
   * What the shape makes of the pill: a `bar` (the capsule), a `card` (wide: the artwork beside
   * everything else) or `tall` (the artwork above it). Named sizes are always a bar.
   */
  const shape = $derived<'bar' | 'wide' | 'tall'>(
    !free || capH < 120 ? 'bar' : capW >= capH * 1.25 ? 'wide' : 'tall'
  )
  /** A bar of your own shape takes the inner sizes of the named size nearest its height. */
  const freeBarSize = $derived(capH < 68 ? 'compact' : capH < 90 ? 'regular' : 'large')

  /** What is drawn: a dot opens into the compact pill while pointed at. */
  const shownSize = $derived(
    free ? freeBarSize : size === 'dot' ? (hover || peek ? 'compact' : 'dot') : size
  )
  /** The height the capsule's own part of the window has, under the card. */
  const SLOT: Record<string, number> = { dot: 76, compact: 96, regular: 108, large: 128 }
  const slot = $derived(free ? capH + 32 : (SLOT[shownSize] ?? 108))
  const cardRoom = $derived(peek && windowHeight >= slot + 200)
  /** A bar of your own shape shows the title from 250px wide, all three buttons from 200. */
  const barText = $derived(free ? capW >= 250 : shownSize !== 'compact' && shownSize !== 'dot')

  // The card shapes: what fits, in this order (the controls always do).
  const PAD = 16
  const artSize = $derived(
    shape === 'wide'
      ? Math.round(Math.min(capH - PAD * 2, capW * 0.42))
      : Math.round(Math.min(capW - PAD * 2, capH * 0.42))
  )
  const bodyHeight = $derived(shape === 'wide' ? capH - PAD * 2 : capH - PAD * 2 - artSize - 12)
  /** The column beside (or under) the artwork: below 330px the quick buttons drop their words. */
  const bodyWidth = $derived(shape === 'wide' ? capW - PAD * 2 - artSize - 16 : capW - PAD * 2)
  const room = $derived.by(() => {
    let left = bodyHeight - 124
    const actions = (values?.['pill.actions'] ?? true) && left >= 36
    if (actions) left -= 36
    const lyricsRoom = (values?.['pill.lyrics'] ?? false) && left >= 66
    if (lyricsRoom) left -= 66
    const visual = (values?.['pill.visualizer'] ?? 'bars') !== 'off' && left >= 24
    return { actions, lyrics: lyricsRoom, visual }
  })
  let bands = $state<number[]>([])
  const visualLook = $derived.by((): 'bars' | 'mirror' | 'wave' => {
    const chosen = values?.['pill.visualizer'] ?? 'bars'
    return chosen === 'off' ? 'bars' : chosen
  })
  /** A long bar of your own shape has room for a little one between the words and buttons. */
  const barVisual = $derived(
    free &&
      shape === 'bar' &&
      capW >= 560 &&
      capH >= 64 &&
      (values?.['pill.visualizer'] ?? 'bars') !== 'off'
  )
  /** The visualizer is drawn now: main asks the engine to listen only then. */
  const visualOn = $derived(
    ((shape !== 'bar' && room.visual) || barVisual) && stage === 'open' && nowPlaying !== null
  )
  $effect(() => {
    window.bsc.pillVisual(visualOn)
    if (!visualOn) bands = []
  })
  /** The line before, the one being sung, and the one after. */
  const lyricTrio = $derived.by((): [string, string, string] => {
    if (lyrics.state !== 'synced' || !nowPlaying || lyrics.track.title !== nowPlaying.title)
      return [
        '',
        lyrics.state === 'loading' ? 'Looking for lyrics…' : 'No synced lyrics for this song',
        ''
      ]
    const at = (i: number): string =>
      lyrics.state === 'synced' ? (lyrics.lines[i]?.text ?? '') : ''
    return [
      at(lyricIndex - 1),
      lyricIndex >= 0 ? at(lyricIndex) || '♪' : '♪',
      at(lyricIndex + 1)
    ]
  })

  // The card shapes have everything the hover card would: it closes if one is formed under it.
  $effect(() => {
    if ((shape !== 'bar' || capW < 250) && peek) {
      peek = false
      window.bsc.pillHover({ hover, peek: false })
    }
  })

  // Stretching by a grip. The capsule stays centred at the bottom of its window (main keeps
  // that), so the size comes straight from where the pointer is: twice its distance from the
  // middle for a side, its height above the bottom for the top.
  let stretchSent = 0
  function startStretch(event: PointerEvent, sides: { top: boolean; x: -1 | 0 | 1 }): void {
    if (event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()
    const grip = event.currentTarget as HTMLElement
    grip.setPointerCapture(event.pointerId)
    if (hoverTimer) clearTimeout(hoverTimer)
    hoverTimer = null
    if (peek) {
      peek = false
      window.bsc.pillHover({ hover: true, peek: false })
    }
    const startW = capW
    const startH = capH
    const shapeAt = (e: PointerEvent): { width: number; height: number } => ({
      width: sides.x === 0 ? startW : Math.abs(e.clientX - window.innerWidth / 2) * 2,
      height: sides.top ? window.innerHeight - 16 - e.clientY : startH
    })
    const move = (e: PointerEvent): void => {
      const next = shapeAt(e)
      stretch = {
        width: Math.round(Math.min(900, Math.max(64, next.width))),
        height: Math.round(Math.min(560, Math.max(56, next.height)))
      }
      const at = performance.now()
      if (at - stretchSent < 50) return
      stretchSent = at
      window.bsc.pillStretch(stretch.width, stretch.height, false)
    }
    const up = (): void => {
      grip.removeEventListener('pointermove', move)
      grip.removeEventListener('pointerup', up)
      grip.removeEventListener('pointercancel', up)
      if (stretch) window.bsc.pillStretch(stretch.width, stretch.height, true)
      // The settings come back with the shape kept; until then, hold it.
      setTimeout(() => (stretch = null), 600)
    }
    grip.addEventListener('pointermove', move)
    grip.addEventListener('pointerup', up)
    grip.addEventListener('pointercancel', up)
  }
  const skin = $derived(values?.['pill.skin'] ?? 'capsule')
  let lyrics = $state<LyricsState>({ state: 'idle' })
  let lyricIndex = $state(-1)
  const lyricClockNow = lyricClock((index) => {
    lyricIndex = index
  })
  const lyricLine = $derived(
    values?.['pill.lyrics'] &&
      lyrics.state === 'synced' &&
      nowPlaying &&
      lyrics.track.title === nowPlaying.title &&
      lyricIndex >= 0
      ? (lyrics.lines[lyricIndex]?.text ?? '')
      : ''
  )
  let listening = $state<ListeningView | null>(null)
  const recent = $derived.by(() => {
    // eslint-disable-next-line svelte/prefer-svelte-reactivity -- a local set, made and read here
    const seen = new Set<string>()
    const out: { url: string; title: string; artist: string; artwork: string }[] = []
    for (const play of listening?.history ?? []) {
      if (seen.has(play.url) || play.url === nowPlaying?.url) continue
      seen.add(play.url)
      out.push(play)
      // While something plays the card also has its buttons: four tracks and the buttons were
      // 33px taller than the card, which squashed the title into the list (seen 2026-12-14).
      if (out.length === (nowPlaying ? 2 : 4)) break
    }
    return out
  })
  let level = $state(0)
  let clickThrough = $state(false)
  let dying = $state(false)
  let query = $state('')
  let customIcon = $state('')
  let toast = $state('')
  let toastTimer: ReturnType<typeof setTimeout> | null = null
  let typed = $state('')
  let typeTimer: ReturnType<typeof setTimeout> | null = null
  // The card's sleep button steps through these, then back to off.
  const sleepChoice = $derived<string>(values?.['general.sleepTimer'] ?? 'off')
  function nextSleep(now: string): string {
    return now === 'off' ? '30' : now === '30' ? '60' : now === '60' ? 'track' : 'off'
  }
  function sleepLabel(now: string): string {
    if (now === 'off') return 'Sleep'
    if (now === 'track') return 'Sleep · song'
    return `Sleep · ${now === '60' ? '1 h' : `${now} min`}`
  }

  /** When the sleep timer fires, as far as the pill saw it being set. */
  let sleepAt = $state<number | null>(null)
  let sleepTotal = 1
  let lastSleep = 'off'
  let now = $state(Date.now())
  let swipe = 0
  let swipeAt = 0
  const colour = $derived(values?.['pill.colour'] ?? 'accent')
  const entrance = $derived(values?.['pill.entrance'] ?? 'curtains')
  const progressStyle = $derived(values?.['pill.progress'] ?? 'line')
  const equaliser = $derived(values?.['look.equaliser'] ?? 'bars')

  /** How far into the track, 0 to 1; SoundCloud's clock moves once a second, the bar eases. */
  const progress = $derived(
    nowPlaying && nowPlaying.duration > 0
      ? Math.min(1, Math.max(0, nowPlaying.elapsed / nowPlaying.duration))
      : 0
  )

  function open(): void {
    if (timer) clearTimeout(timer)
    stage = 'closed'
    // One frame closed, then open, so the transition has a start to run from.
    requestAnimationFrame(() => {
      stage = 'opening'
      timer = setTimeout(() => (stage = 'open'), ms(entranceMs()))
    })
  }

  function close(then: () => void): void {
    if (stage === 'closing') return
    if (timer) clearTimeout(timer)
    afterClose = then
    stage = 'closing'
    timer = setTimeout(() => {
      stage = 'closed'
      afterClose?.()
      afterClose = null
    }, ms(entranceMs()))
  }

  function entranceMs(): number {
    return entrance === 'curtains' ? 420 : entrance === 'fade' ? 260 : 340
  }

  function showVolume(next: { level: number; muted: boolean } | null): void {
    if (!next) return
    volume = next
    if (volumeTimer) clearTimeout(volumeTimer)
    volumeTimer = setTimeout(() => (volume = null), 1400)
  }

  function changeVolume(action: 'up' | 'down' | 'mute'): void {
    void window.bsc.pillVolume(action).then(showVolume)
  }

  /** The mouse wheel over the pill: ReSound's volume, at most one step per 60ms of scrolling. */
  function onWheel(event: WheelEvent): void {
    // A sideways swipe on a touchpad skips ("Swipe to skip").
    if (values?.['pill.gestures'] && Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
      event.preventDefault()
      const t = performance.now()
      if (t - swipeAt > 400) swipe = 0
      swipeAt = t
      swipe += event.deltaX
      if (Math.abs(swipe) > 140) {
        window.bsc.pillPlayback(swipe > 0 ? 'next' : 'previous')
        swipe = 0
        swipeAt = t + 600
      }
      return
    }
    if (!values?.['pill.volume']) return
    event.preventDefault()
    const now = performance.now()
    if (now - lastWheel < 60) return
    lastWheel = now
    changeVolume(event.deltaY < 0 ? 'up' : 'down')
  }

  function onKey(event: KeyboardEvent): void {
    if (
      event.target instanceof HTMLButtonElement &&
      (event.key === ' ' || event.key === 'Enter')
    )
      return
    const act: Record<string, () => void> = {
      ' ': () => window.bsc.pillPlayback('playPause'),
      k: () => window.bsc.pillPlayback('playPause'),
      ArrowLeft: () => window.bsc.pillPlayback('previous'),
      ArrowRight: () => window.bsc.pillPlayback('next'),
      ArrowUp: () => changeVolume('up'),
      ArrowDown: () => changeVolume('down'),
      m: () => changeVolume('mute'),
      Enter: () => close(() => window.bsc.pillDone('expand')),
      Escape: () => close(() => window.bsc.pillDone('hide'))
    }
    const run = act[event.key]
    if (run) {
      event.preventDefault()
      run()
    }
  }

  /** A ripple from where a button was pressed ("Buttons bounce when pressed"). */
  function ripple(node: HTMLElement): { destroy(): void } {
    const down = (event: PointerEvent): void => {
      if (!values?.['look.pressFeedback'] || look.motion === 'off') return
      const box = node.getBoundingClientRect()
      const dot = document.createElement('span')
      dot.className = 'ripple'
      const d = Math.max(box.width, box.height) * 2
      dot.style.width = dot.style.height = `${d}px`
      dot.style.left = `${event.clientX - box.left - d / 2}px`
      dot.style.top = `${event.clientY - box.top - d / 2}px`
      dot.style.animationDuration = `${ms(520)}ms`
      node.appendChild(dot)
      setTimeout(() => dot.remove(), ms(520) + 40)
    }
    node.addEventListener('pointerdown', down)
    return { destroy: () => node.removeEventListener('pointerdown', down) }
  }

  // How far a long title has to slide to show all of it.
  $effect(() => {
    void nowPlaying?.title
    void size
    if (!titleBox || !titleText) return
    requestAnimationFrame(() => {
      if (titleBox && titleText)
        overflow = Math.max(0, titleText.scrollWidth - titleBox.clientWidth)
    })
  })

  function enter(): void {
    if (leaveTimer) clearTimeout(leaveTimer)
    leaveTimer = null
    if (!hover) {
      hover = true
      window.bsc.pillHover({ hover: true, peek })
    }
    if (!peek && values?.['pill.peek'] && shape === 'bar' && capW >= 250 && !hoverTimer) {
      hoverTimer = setTimeout(() => {
        hoverTimer = null
        if (!hover) return
        peek = true
        void window.bsc.getListening().then((v) => (listening = v))
        window.bsc.pillHover({ hover: true, peek: true })
      }, 550)
    }
  }

  function leave(): void {
    if (hoverTimer) clearTimeout(hoverTimer)
    hoverTimer = null
    if (leaveTimer) clearTimeout(leaveTimer)
    // A moment's grace: the window resizes under the pointer as the card comes and goes.
    leaveTimer = setTimeout(() => {
      leaveTimer = null
      if (document.activeElement?.closest('.card')) return
      hover = false
      peek = false
      window.bsc.pillHover({ hover: false, peek: false })
    }, 380)
  }

  function say(text: string): void {
    toast = text
    if (toastTimer) clearTimeout(toastTimer)
    toastTimer = setTimeout(() => (toast = ''), 1800)
  }

  async function shareCard(how: 'copy' | 'save'): Promise<void> {
    if (!nowPlaying) return
    const accent = getComputedStyle(document.documentElement)
      .getPropertyValue('--bsc-accent')
      .trim()
    const font = getComputedStyle(document.body).fontFamily || 'sans-serif'
    const png = await drawNowPlayingCard(
      nowPlaying,
      /^#[0-9a-f]{6}$/i.test(accent) ? accent : '#b48cff',
      font
    )
    if (!png) return say('Couldn’t draw the card')
    const ok = await window.bsc.shareImage(
      png,
      how,
      `${nowPlaying.artist} - ${nowPlaying.title}`
    )
    if (ok) say(how === 'copy' ? 'Card copied' : 'Card saved')
  }

  function search(event: SubmitEvent): void {
    event.preventDefault()
    if (!query.trim()) return
    window.bsc.pillSearch(query)
    query = ''
  }

  // The typewriter: a new title types itself out.
  $effect(() => {
    const title = nowPlaying ? nowPlaying.title : 'ReSound'
    if (typeTimer) clearTimeout(typeTimer)
    if (!values?.['look.typewriter'] || look.motion === 'off') {
      typed = title
      return
    }
    typed = ''
    let i = 0
    const step = (): void => {
      i += 1
      typed = title.slice(0, i)
      if (i < title.length) typeTimer = setTimeout(step, ms(38))
    }
    typeTimer = setTimeout(step, ms(120))
  })

  // The sleep timer, as the pill sees it set, for its ring.
  $effect(() => {
    const choice = values?.['general.sleepTimer'] ?? 'off'
    if (choice === lastSleep) return
    lastSleep = choice
    const minutes = Number(choice)
    if (Number.isFinite(minutes) && minutes > 0) {
      sleepTotal = minutes * 60_000
      sleepAt = Date.now() + sleepTotal
    } else sleepAt = null
  })
  const ringShown = $derived(
    (values?.['pill.timerRing'] ?? true) &&
      ((sleepAt !== null && sleepAt > now) || values?.['general.sleepTimer'] === 'track')
  )
  const ringLeft = $derived(
    values?.['general.sleepTimer'] === 'track'
      ? 1 - progress
      : sleepAt !== null
        ? Math.max(0, Math.min(1, (sleepAt - now) / sleepTotal))
        : 0
  )

  // The endless loops (glow, spin, bars, title) move together on one clock (lib/frame-clock.ts).
  onMount(() => startFrameClock())

  onMount(() => {
    const offTick = tickOnPress()
    // The ring's clock: once a second, and only while the ring is drawn.
    let clockTimer: ReturnType<typeof setTimeout> | null = null
    const tickClock = (): void => {
      now = Date.now()
      clockTimer = setTimeout(tickClock, ringShown ? 1000 : 5000)
    }
    tickClock()
    const onResize = (): void => {
      windowHeight = window.innerHeight
      windowWidth = window.innerWidth
    }
    window.addEventListener('resize', onResize)
    const offLyrics = window.bsc.onLyrics((next) => {
      lyrics = next
      if (next.state === 'synced') lyricClockNow.setLines(next.lines, next.offset)
      else lyricClockNow.setLines(null, 0)
    })
    void window.bsc.getLyrics().then((next) => {
      if (!next) return
      lyrics = next
      if (next.state === 'synced') lyricClockNow.setLines(next.lines, next.offset)
    })
    const offLevel = window.bsc.onPillLevel((next) => {
      level = next
    })
    const offBands = window.bsc.onPillBands((next) => {
      bands = next
    })
    const offThrough = window.bsc.onPillClickThrough((on) => {
      clickThrough = on
    })
    const offCard = window.bsc.onPillMakeCard((how) => {
      void shareCard(how)
    })
    const offDeath = window.bsc.onPillDeath(() => {
      dying = false
      requestAnimationFrame(() => (dying = true))
      setTimeout(() => (dying = false), 1400)
    })
    const offListening = window.bsc.onListeningChanged(() => {
      if (peek) void window.bsc.getListening().then((v) => (listening = v))
    })
    const offIcon = window.bsc.onCustomIconChanged((icon) => {
      customIcon = icon
    })
    void window.bsc.getCustomIcon().then((icon) => (customIcon = icon))
    const offShown = window.bsc.onPillShown(() => {
      open()
    })
    // Its right-click menu (Open, Hide, Quit) and the shortcut: it goes, then main acts.
    const offClosing = window.bsc.onPillClosing((action) => {
      close(() => window.bsc.pillDone(action))
    })
    const offNow = window.bsc.onNowPlaying((np) => {
      nowPlaying = np
      lyricClockNow.setReading(np)
    })
    const offSettings = window.bsc.onSettingsChanged((s) => {
      values = s
    })
    const offColour = window.bsc.onArtworkColour((c) => {
      artworkColour = c
    })
    void window.bsc.getNowPlaying().then((np) => (nowPlaying = np))
    void window.bsc.getSettings().then((s) => (values = s))
    void window.bsc.getArtworkColour().then((c) => (artworkColour = c))
    window.addEventListener('keydown', onKey)
    return () => {
      offTick()
      if (clockTimer) clearTimeout(clockTimer)
      window.removeEventListener('resize', onResize)
      offLyrics()
      offLevel()
      offBands()
      window.bsc.pillVisual(false)
      offThrough()
      offCard()
      offDeath()
      offListening()
      offIcon()
      lyricClockNow.stop()
      offShown()
      offClosing()
      offNow()
      offSettings()
      offColour()
      window.removeEventListener('keydown', onKey)
    }
  })

  const shown = $derived(stage === 'opening' || stage === 'open')
  const shade = $derived(
    colour === 'black'
      ? '#08080c'
      : colour === 'glass'
        ? 'rgb(18 17 26 / 90%)'
        : colour === 'artwork' && artworkColour
          ? `color-mix(in srgb, ${artworkColour} 48%, #0a0910)`
          : 'color-mix(in srgb, var(--bsc-accent) 44%, #0a0910)'
  )
  const halo = $derived(
    colour === 'artwork' && artworkColour ? artworkColour : 'var(--bsc-accent)'
  )
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class="stage"
  class:through={clickThrough}
  style:--shade={shade}
  style:--halo={halo}
  style:--opacity={(values?.['pill.opacity'] ?? 100) / 100}
  style:--speed={`${ms(1000)}ms`}
  style:--level={level}
  style:--slot={`${slot}px`}
  onpointerenter={enter}
  onpointerleave={leave}
>
  {#if cardRoom && nowPlaying !== undefined}
    <div
      class="card skin-{skin}"
      data-bsc-pill-card
      data-rs-glass
      in:fly={{ y: 16, duration: ms(260), easing: cubicOut }}
      out:fade={{ duration: ms(140) }}
    >
      <div class="card-cover">
        {#if nowPlaying?.artwork}
          <img
            src={nowPlaying.artwork.replace(/-t\d+x\d+\./, '-t500x500.')}
            alt=""
            draggable="false"
          />
        {:else}
          <svg viewBox="0 0 24 24" aria-hidden="true"
            ><path d={markPath(values?.['look.moon'] ?? 'moon')} class="fill" /></svg
          >
        {/if}
      </div>
      <div class="card-side">
        <p class="card-title">{nowPlaying ? nowPlaying.title : 'Nothing playing'}</p>
        <p class="card-artist">
          {nowPlaying ? nowPlaying.artist : 'Play something on SoundCloud'}
        </p>
        {#if recent.length > 0}
          <p class="card-head">Recently played</p>
          <ul class="recent">
            {#each recent as track (track.url)}
              <li>
                <button
                  title={`${track.artist} — ${track.title}`}
                  onclick={() => window.bsc.openPage(track.url)}
                >
                  {#if track.artwork}<img
                      src={track.artwork}
                      alt=""
                      draggable="false"
                    />{:else}<span class="blank"></span>{/if}
                  <span class="r-title">{track.title}</span>
                </button>
              </li>
            {/each}
          </ul>
        {/if}
        <form class="find" onsubmit={search}>
          <svg viewBox="0 0 24 24" aria-hidden="true"
            ><path d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4" /></svg
          >
          <input
            bind:value={query}
            placeholder="Search SoundCloud"
            aria-label="Search SoundCloud"
            spellcheck="false"
          />
        </form>
        {#if nowPlaying}
          <div class="card-actions">
            <button
              onclick={() => void shareCard('copy')}
              title="Copy a picture of what’s playing">Copy card</button
            >
            <button onclick={() => window.bsc.pillPlayback('next')} title="Skip">Skip</button>
            <button
              class="sleep"
              class:on={sleepChoice !== 'off'}
              onclick={() => window.bsc.pillSleep(nextSleep(sleepChoice))}
              title="Sleep timer: press again for longer, then off"
              >{sleepLabel(sleepChoice)}</button
            >
          </div>
        {/if}
      </div>
    </div>
  {/if}
  <div class="slot">
    <!-- The breathing glow, on its own layer behind the capsule (which clips anything past its
         edge): only its opacity moves, so the graphics card fades it without repainting. As a
         box-shadow animation it cost about 100% of a low-end laptop's CPU (measured
         2026-12-14). -->
    <div class="pill-wrap">
      <span
        class="halo"
        class:on={shown &&
          nowPlaying?.playing &&
          (values?.['pill.glow'] ?? true) &&
          (values?.['look.playingPulse'] ?? true) &&
          look.motion === 'full' &&
          !(values?.['pill.moodLight'] ?? false)}
        aria-hidden="true"
      ></span>
      {#if (values?.['pill.grips'] ?? true) && !clickThrough && size !== 'dot'}
        <!-- Grips to stretch it by: the top edge, the sides and the top corners. -->
        {#each [{ k: 'top', top: true, x: 0 }, { k: 'left', top: false, x: -1 }, { k: 'right', top: false, x: 1 }, { k: 'tl', top: true, x: -1 }, { k: 'tr', top: true, x: 1 }] as const as grip (grip.k)}
          <span
            class="grip {grip.k}"
            class:show={hover && !peek}
            aria-hidden="true"
            onpointerdown={(event) => startStretch(event, { top: grip.top, x: grip.x })}
          ></span>
        {/each}
      {/if}
      <div
        class="pill {shownSize} enter-{entrance} skin-{skin} shape-{shape}"
        class:free
        class:tight={free && shape === 'bar' && capW < 200}
        class:tiny={free && shape === 'bar' && capW < 130}
        style:width={free ? `${capW}px` : null}
        style:height={free ? `${capH}px` : null}
        style:--h={free && shape === 'bar' ? `${capH}px` : null}
        style:--art={free && shape === 'bar'
          ? `${Math.round(Math.min(capH - 18, capH * 0.78))}px`
          : null}
        class:shown
        class:animate={look.motion !== 'off'}
        class:playing={nowPlaying?.playing}
        class:glow={values?.['pill.glow'] ?? true}
        class:pulse={(values?.['look.playingPulse'] ?? true) && look.motion === 'full'}
        class:press={(values?.['look.pressFeedback'] ?? true) && look.motion !== 'off'}
        class:mood={values?.['pill.moodLight'] ?? false}
        class:dying
        data-bsc-pill
        data-rs-glass
        tabindex="-1"
        onwheel={onWheel}
        onauxclick={(event) => {
          // The middle button plays and pauses, as on many players.
          if (event.button === 1) window.bsc.pillPlayback('playPause')
        }}
        oncontextmenu={(event) => {
          event.preventDefault()
          window.bsc.pillMenu()
        }}
      >
        {#if progressStyle === 'fill' && nowPlaying}
          <span class="fill" style:transform={`scaleX(${progress})`} aria-hidden="true"></span>
        {/if}

        {#if shape !== 'bar'}
          <div class="lay {shape}" style:--art-size={`${artSize}px`} style:--pad={`${PAD}px`}>
            <div
              class="big-art"
              aria-hidden="true"
              ondblclick={() => close(() => window.bsc.pillDone('expand'))}
            >
              {#key nowPlaying?.artwork ?? ''}
                <div
                  class="art-layer"
                  in:fade={{ duration: ms(380) }}
                  out:fade={{ duration: ms(380) }}
                >
                  {#if nowPlaying?.artwork}
                    <img
                      src={nowPlaying.artwork.replace(/-t\d+x\d+\./, '-t500x500.')}
                      alt=""
                      draggable="false"
                    />
                  {:else if values?.['look.moon'] === 'custom' && customIcon}
                    <img src={customIcon} alt="" draggable="false" />
                  {:else}
                    <svg viewBox="0 0 24 24" class="mark">
                      <path d={markPath(values?.['look.moon'] ?? 'moon')} class="moon" />
                    </svg>
                  {/if}
                </div>
              {/key}
            </div>
            <div class="body">
              <div class="meta">
                <p class="c-title" title={nowPlaying?.title ?? ''}>
                  {nowPlaying ? nowPlaying.title : 'Nothing playing'}
                </p>
                <p class="c-artist">
                  {#if nowPlaying?.playing && equaliser !== 'off'}
                    <span
                      class="eq {equaliser}"
                      class:still={look.motion === 'off'}
                      aria-hidden="true"><i></i><i></i><i></i><i></i></span
                    >
                  {/if}
                  <span class="who"
                    >{nowPlaying ? nowPlaying.artist : 'Play something on SoundCloud'}</span
                  >
                </p>
              </div>
              {#if room.lyrics}
                <div class="c-lyrics" aria-live="off">
                  {#key lyricTrio[1]}
                    <p class="dim">{lyricTrio[0]}</p>
                    <p class="now" in:fly={{ y: 8, duration: ms(260), easing: cubicOut }}>
                      {lyricTrio[1]}
                    </p>
                    <p class="dim">{lyricTrio[2]}</p>
                  {/key}
                </div>
              {/if}
              {#if room.visual}
                <div class="c-visual">
                  <PillVisualizer
                    {bands}
                    look={visualLook}
                    colour={artworkColour && colour === 'artwork' ? artworkColour : '#f4f2fa'}
                  />
                </div>
              {:else}
                <div class="c-spacer"></div>
              {/if}
              <div class="c-progress">
                <span>{nowPlaying ? formatClock(nowPlaying.elapsed) : '0:00'}</span>
                <span class="track"
                  ><span class="done" style:transform={`scaleX(${progress})`}></span></span
                >
                <span>{nowPlaying ? formatClock(nowPlaying.duration) : '0:00'}</span>
              </div>
              <div class="c-controls">
                <button
                  class="round small"
                  title="Quieter (↓, or scroll)"
                  aria-label="Turn ReSound down"
                  use:ripple
                  onclick={() => changeVolume('down')}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true"
                    ><path d="M4 10v4h3l4 4V6L7 10z" class="fill" /><path d="M15 12h5" /></svg
                  >
                </button>
                <button
                  class="round"
                  title="Previous (←)"
                  aria-label="Previous track"
                  disabled={!nowPlaying}
                  use:ripple
                  onclick={() => window.bsc.pillPlayback('previous')}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true"
                    ><path d="M7 6v12" /><path d="M18 6.5v11L9.5 12z" class="fill" /></svg
                  >
                </button>
                <button
                  class="round play"
                  title={nowPlaying?.playing ? 'Pause (Space)' : 'Play (Space)'}
                  aria-label={nowPlaying?.playing ? 'Pause' : 'Play'}
                  disabled={!nowPlaying}
                  use:ripple
                  onclick={() => window.bsc.pillPlayback('playPause')}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    {#if nowPlaying?.playing}
                      <rect x="7" y="6" width="3.5" height="12" rx="1.2" class="fill" /><rect
                        x="13.5"
                        y="6"
                        width="3.5"
                        height="12"
                        rx="1.2"
                        class="fill"
                      />
                    {:else}
                      <path d="M8.5 5.8v12.4L18.5 12z" class="fill" />
                    {/if}
                  </svg>
                </button>
                <button
                  class="round"
                  title="Next (→)"
                  aria-label="Next track"
                  disabled={!nowPlaying}
                  use:ripple
                  onclick={() => window.bsc.pillPlayback('next')}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true"
                    ><path d="M17 6v12" /><path d="M6 6.5v11l8.5-5.5z" class="fill" /></svg
                  >
                </button>
                <button
                  class="round small"
                  title="Louder (↑, or scroll)"
                  aria-label="Turn ReSound up"
                  use:ripple
                  onclick={() => changeVolume('up')}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true"
                    ><path d="M4 10v4h3l4 4V6L7 10z" class="fill" /><path
                      d="M15 12h5M17.5 9.5v5"
                    /></svg
                  >
                </button>
              </div>
              {#if room.actions}
                <div class="c-actions" class:icons={bodyWidth < 330}>
                  <button
                    class:on={sleepChoice !== 'off'}
                    title="Sleep timer: press again for longer, then off"
                    aria-label={sleepLabel(sleepChoice)}
                    onclick={() => window.bsc.pillSleep(nextSleep(sleepChoice))}
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true"
                      ><path d="M19 14.5A7.5 7.5 0 0 1 9.5 5 7.5 7.5 0 1 0 19 14.5z" /></svg
                    ><span class="lbl">{sleepLabel(sleepChoice)}</span>
                  </button>
                  <button
                    disabled={!nowPlaying}
                    title="Same vibe: a station of songs like this one"
                    aria-label="Same vibe"
                    onclick={() => window.bsc.pillAction('same-vibe')}
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true"
                      ><path
                        d="M12 12h.01M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.6 5.6a9 9 0 0 0 0 12.8M18.4 5.6a9 9 0 0 1 0 12.8"
                      /></svg
                    ><span class="lbl">Same vibe</span>
                  </button>
                  <button
                    disabled={!nowPlaying}
                    title="Copy the track’s link"
                    aria-label="Copy link"
                    onclick={() => {
                      window.bsc.pillAction('copy-link')
                      say('Link copied')
                    }}
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true"
                      ><path
                        d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"
                      /></svg
                    ><span class="lbl">Copy link</span>
                  </button>
                  <button
                    class:on={values?.['pill.lyrics'] ?? false}
                    title="Synced lyrics in the pill, from LRCLIB"
                    aria-label="Lyrics"
                    onclick={() => window.bsc.pillAction('lyrics-pane')}
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true"
                      ><path d="M4 6h16M4 11h10M4 16h13M4 21h7" /></svg
                    ><span class="lbl">Lyrics</span>
                  </button>
                </div>
              {/if}
            </div>
            <button
              class="menu corner"
              title="Open ReSound (Enter). Right-click the pill for more"
              aria-label="Open ReSound"
              data-bsc-pill-expand
              use:ripple
              onclick={() => close(() => window.bsc.pillDone('expand'))}
            >
              <span class="burger" aria-hidden="true"><i></i><i></i></span>
            </button>
          </div>
        {:else}
          <div
            class="art {values?.['pill.artShape'] ?? 'circle'}"
            class:spin={(values?.['pill.artSpin'] ?? true) &&
              (values?.['pill.artShape'] ?? 'circle') === 'circle' &&
              look.motion === 'full'}
            aria-hidden="true"
            ondblclick={() => close(() => window.bsc.pillDone('expand'))}
          >
            {#key nowPlaying?.artwork ?? ''}
              <div
                class="art-layer"
                in:fade={{ duration: ms(380) }}
                out:fade={{ duration: ms(380) }}
              >
                {#if nowPlaying?.artwork}
                  <img src={nowPlaying.artwork} alt="" draggable="false" />
                {:else if values?.['look.moon'] === 'custom' && customIcon}
                  <img src={customIcon} alt="" draggable="false" />
                {:else}
                  <svg viewBox="0 0 24 24" class="mark">
                    <path d={markPath(values?.['look.moon'] ?? 'moon')} class="moon" />
                  </svg>
                {/if}
              </div>
            {/key}
            {#if skin === 'vinyl' || skin === 'cassette'}<span class="hole" aria-hidden="true"
              ></span>{/if}
          </div>
          {#if ringShown}
            <svg class="ring" viewBox="0 0 100 100" aria-hidden="true">
              <circle cx="50" cy="50" r="46" class="ring-track" />
              <circle
                cx="50"
                cy="50"
                r="46"
                class="ring-left"
                pathLength="100"
                stroke-dasharray={`${(ringLeft * 100).toFixed(2)} 100`}
              />
            </svg>
          {/if}

          {#if barText}
            <div class="text">
              {#key `${nowPlaying?.title ?? ''}|${nowPlaying?.artist ?? ''}`}
                <div class="lines" in:fly={{ y: 10, duration: ms(320), easing: cubicOut }}>
                  <span class="title-box" bind:this={titleBox}>
                    <span
                      class="title"
                      class:marquee={(values?.['pill.marquee'] ?? true) &&
                        overflow > 0 &&
                        look.motion !== 'off'}
                      style:--overflow={`${overflow}px`}
                      style:--marquee-ms={`${Math.round(4000 + overflow * 40)}ms`}
                      bind:this={titleText}
                      >{typed}{#if values?.['look.typewriter'] && typed.length < (nowPlaying?.title ?? 'ReSound').length}<i
                          class="caret"
                        ></i>{/if}</span
                    >
                  </span>
                  <span class="artist">
                    {#if nowPlaying?.playing && equaliser !== 'off'}
                      <span
                        class="eq {equaliser}"
                        class:still={look.motion === 'off'}
                        aria-hidden="true"><i></i><i></i><i></i><i></i></span
                      >
                    {/if}
                    <span class="who" class:sung={lyricLine !== ''}
                      >{lyricLine || (nowPlaying ? nowPlaying.artist : 'Nothing playing')}</span
                    >
                    {#if nowPlaying && (values?.['pill.time'] ?? true) && nowPlaying.duration > 0}
                      <span class="time"
                        >{formatClock(nowPlaying.elapsed)} / {formatClock(
                          nowPlaying.duration
                        )}</span
                      >
                    {/if}
                  </span>
                </div>
              {/key}
            </div>
          {/if}

          {#if barVisual}
            <div class="bar-visual">
              <PillVisualizer
                {bands}
                look={visualLook}
                colour={artworkColour && colour === 'artwork' ? artworkColour : '#f4f2fa'}
              />
            </div>
          {/if}
          <div class="controls">
            <button
              class="round"
              title="Previous (←)"
              aria-label="Previous track"
              disabled={!nowPlaying}
              use:ripple
              onclick={() => window.bsc.pillPlayback('previous')}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true"
                ><path d="M7 6v12" /><path d="M18 6.5v11L9.5 12z" class="fill" /></svg
              >
            </button>
            <button
              class="round play"
              title={nowPlaying?.playing ? 'Pause (Space)' : 'Play (Space)'}
              aria-label={nowPlaying?.playing ? 'Pause' : 'Play'}
              disabled={!nowPlaying}
              use:ripple
              onclick={() => window.bsc.pillPlayback('playPause')}
            >
              {#key nowPlaying?.playing ?? false}
                <svg
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  in:scale={{ duration: ms(220), start: 0.4, easing: cubicOut }}
                >
                  {#if nowPlaying?.playing}
                    <rect x="7" y="6" width="3.5" height="12" rx="1.2" class="fill" /><rect
                      x="13.5"
                      y="6"
                      width="3.5"
                      height="12"
                      rx="1.2"
                      class="fill"
                    />
                  {:else}
                    <path d="M8.5 5.8v12.4L18.5 12z" class="fill" />
                  {/if}
                </svg>
              {/key}
            </button>
            <button
              class="round"
              title="Next (→)"
              aria-label="Next track"
              disabled={!nowPlaying}
              use:ripple
              onclick={() => window.bsc.pillPlayback('next')}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true"
                ><path d="M17 6v12" /><path d="M6 6.5v11l8.5-5.5z" class="fill" /></svg
              >
            </button>
            {#if shownSize === 'large' && (!free || capW >= 520)}
              <span class="divider" aria-hidden="true"></span>
              <button
                class="round small"
                title="Quieter (↓, or scroll)"
                aria-label="Turn ReSound down"
                use:ripple
                onclick={() => changeVolume('down')}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true"
                  ><path d="M4 10v4h3l4 4V6L7 10z" class="fill" /><path d="M15 12h5" /></svg
                >
              </button>
              <button
                class="round small"
                title="Louder (↑, or scroll)"
                aria-label="Turn ReSound up"
                use:ripple
                onclick={() => changeVolume('up')}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true"
                  ><path d="M4 10v4h3l4 4V6L7 10z" class="fill" /><path
                    d="M15 12h5M17.5 9.5v5"
                  /></svg
                >
              </button>
            {/if}
          </div>

          <!-- The capsule's own button, as drawn in the reference: two bars in a round, lighter well. -->
          <button
            class="menu"
            title="Open ReSound (Enter). Right-click the pill for more"
            aria-label="Open ReSound"
            data-bsc-pill-expand
            use:ripple
            onclick={() => close(() => window.bsc.pillDone('expand'))}
          >
            <span class="burger" aria-hidden="true"><i></i><i></i></span>
          </button>

          {#if progressStyle === 'line' && nowPlaying}
            <span class="line" aria-hidden="true"
              ><span class="done" style:transform={`scaleX(${progress})`}></span></span
            >
          {/if}
        {/if}

        {#if volume}
          <div class="volume" role="status" transition:fade={{ duration: ms(160) }}>
            <svg viewBox="0 0 24 24" aria-hidden="true"
              ><path d="M4 10v4h3l4 4V6L7 10z" class="fill" />{#if !volume.muted}<path
                  d="M15 9.5a3.5 3.5 0 0 1 0 5M17.5 7a7 7 0 0 1 0 10"
                />{/if}</svg
            >
            <span class="meter"
              ><span style:width={`${volume.muted ? 0 : volume.level * 100}%`}></span></span
            >
            <span class="level"
              >{volume.muted ? 'Muted' : `${Math.round(volume.level * 100)}%`}</span
            >
          </div>
        {/if}

        {#if toast}
          <div class="toast" role="status" transition:fade={{ duration: ms(160) }}>{toast}</div>
        {/if}
        {#if dying}<span class="death" aria-hidden="true"></span>{/if}

        <!-- The curtains: two velvet halves that meet in the middle, inside the capsule's shape. -->
        {#if entrance === 'curtains'}
          <div class="curtain left" class:shut={!shown} aria-hidden="true"></div>
          <div class="curtain right" class:shut={!shown} aria-hidden="true"></div>
        {/if}
      </div>
    </div>
  </div>
</div>

<style>
  :global(html),
  :global(body) {
    margin: 0;
    height: 100%;
    background: transparent;
    overflow: hidden;
    font-family: var(--bsc-font);
    user-select: none;
  }
  :global(#app) {
    height: 100%;
  }

  .stage {
    height: 100%;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    align-items: center;
    zoom: 1;
  }
  .stage.through {
    opacity: 0.72;
  }
  .slot {
    flex: none;
    width: 100%;
    height: var(--slot);
    display: grid;
    place-items: center;
  }

  /* The capsule: solid, in its colour's deep shade, lit from the top like the reference. */
  .pill {
    --ink: #f4f2fa;
    --ink-2: color-mix(in srgb, #f4f2fa 62%, transparent);
    --h: 76px;
    --art: 56px;
    --pad: 10px;
    position: relative;
    box-sizing: border-box;
    width: 440px;
    height: var(--h);
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 0 10px;
    border-radius: 999px;
    overflow: hidden;
    opacity: var(--opacity);
    background:
      linear-gradient(180deg, rgb(255 255 255 / 10%), rgb(255 255 255 / 0%) 55%), var(--shade);
    box-shadow:
      0 10px 24px rgb(0 0 0 / 50%),
      inset 0 1px 0 rgb(255 255 255 / 14%),
      inset 0 -1px 0 rgb(0 0 0 / 30%);
    color: var(--ink);
    outline: none;
    -webkit-app-region: drag;
  }
  .pill.compact {
    --h: 64px;
    --art: 46px;
    --pad: 9px;
    width: 300px;
    gap: 8px;
    padding: 0 9px;
    justify-content: space-between;
  }
  .pill.large {
    --h: 96px;
    --art: 72px;
    --pad: 12px;
    width: 560px;
    gap: 14px;
    padding: 0 12px;
  }
  .pill.glow {
    box-shadow:
      0 10px 24px rgb(0 0 0 / 50%),
      0 0 18px color-mix(in srgb, var(--halo) 35%, transparent),
      inset 0 1px 0 rgb(255 255 255 / 14%),
      inset 0 -1px 0 rgb(0 0 0 / 30%);
  }
  .pill-wrap {
    position: relative;
    display: grid;
  }
  /* While it breathes, the capsule keeps its plain shadow and the halo behind it does the
     glowing: the same 14px to 22px swell, drawn once and faded. */
  .halo {
    position: absolute;
    inset: 0;
    border-radius: 999px;
    box-shadow: 0 0 22px color-mix(in srgb, var(--halo) 55%, transparent);
    opacity: 0;
    pointer-events: none;
    will-change: opacity;
    transition: opacity calc(var(--speed) * 0.3);
  }
  .halo.on {
    animation: breathe calc(var(--speed) * 3) ease-in-out infinite;
  }
  .pill-wrap:has(.halo.on) .pill.glow {
    box-shadow:
      0 10px 24px rgb(0 0 0 / 50%),
      inset 0 1px 0 rgb(255 255 255 / 14%),
      inset 0 -1px 0 rgb(0 0 0 / 30%);
  }
  @keyframes breathe {
    0%,
    100% {
      opacity: 0.45;
    }
    50% {
      opacity: 1;
    }
  }

  /* The tiny dot: just the cover, glowing; it opens into the compact pill when pointed at. */
  .pill.dot {
    --h: 60px;
    --art: 48px;
    --pad: 6px;
    width: 60px;
    padding: 0 6px;
    gap: 0;
    justify-content: center;
  }
  .pill.dot .controls,
  .pill.dot .menu,
  .pill.dot .line,
  .pill.dot .fill {
    display: none;
  }

  /* The mood light: the glow follows the beat (main sends the level about 30 times a second). */
  .pill.glow.mood.playing {
    animation: none;
    box-shadow:
      0 10px 24px rgb(0 0 0 / 50%),
      0 0 calc(10px + 34px * var(--level))
        color-mix(in srgb, var(--halo) calc(25% + 65% * var(--level)), transparent),
      inset 0 1px 0 rgb(255 255 255 / 14%),
      inset 0 -1px 0 rgb(0 0 0 / 30%);
    transition: box-shadow 70ms linear;
  }

  /* Return by Death: a crimson flash, then it fades away. */
  .death {
    position: absolute;
    inset: 0;
    z-index: 5;
    pointer-events: none;
    border-radius: inherit;
    background: radial-gradient(circle at 30% 50%, rgb(255 40 60 / 85%), rgb(120 0 20 / 90%));
    animation: death 1.3s ease-out forwards;
  }
  @keyframes death {
    0% {
      opacity: 0;
    }
    12% {
      opacity: 1;
    }
    100% {
      opacity: 0;
    }
  }

  /* The sleep timer's ring around the cover. */
  .ring {
    position: absolute;
    left: calc(var(--pad) - 4px);
    top: 50%;
    width: calc(var(--art) + 8px);
    height: calc(var(--art) + 8px);
    transform: translateY(-50%) rotate(-90deg);
    pointer-events: none;
    z-index: 2;
  }
  .ring circle {
    fill: none;
    stroke-width: 4;
  }
  .ring-track {
    stroke: rgb(255 255 255 / 14%);
  }
  .ring-left {
    stroke: var(--halo);
    stroke-linecap: round;
    transition: stroke-dasharray 1s linear;
  }

  .toast {
    position: absolute;
    inset: 8px;
    z-index: 3;
    display: grid;
    place-items: center;
    border-radius: 999px;
    background: color-mix(in srgb, var(--shade) 94%, #000);
    font-size: 14px;
    font-weight: 650;
    pointer-events: none;
  }
  .caret {
    display: inline-block;
    width: 2px;
    height: 1em;
    margin-left: 1px;
    vertical-align: -2px;
    background: var(--ink);
    animation: blink 0.8s steps(2) infinite;
  }
  @keyframes blink {
    to {
      opacity: 0;
    }
  }
  .who.sung {
    color: var(--ink);
    font-style: italic;
  }

  /* ── Skins ─────────────────────────────────────────────────────────────────────────────── */
  /* Vinyl: a black record, grooves and all, its label the cover. */
  .pill.skin-vinyl {
    background:
      repeating-radial-gradient(
        circle at calc(var(--pad) + var(--art) / 2) 50%,
        rgb(255 255 255 / 0%) 0 3px,
        rgb(255 255 255 / 5%) 3px 4px
      ),
      radial-gradient(circle at 20% 0%, rgb(255 255 255 / 12%), transparent 55%), #09090b;
    box-shadow:
      0 10px 24px rgb(0 0 0 / 55%),
      inset 0 0 0 2px color-mix(in srgb, var(--halo) 45%, transparent);
  }
  .skin-vinyl .art,
  .skin-cassette .art {
    border-radius: 50%;
  }
  .skin-vinyl .art {
    box-shadow:
      0 0 0 3px #050506,
      0 0 0 4px color-mix(in srgb, var(--halo) 60%, transparent);
  }
  .hole {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 7px;
    height: 7px;
    margin: -3.5px 0 0 -3.5px;
    border-radius: 50%;
    background: #050506;
    box-shadow: 0 0 0 1px rgb(255 255 255 / 25%);
  }
  /* Cassette: a squarer shell with a label stripe and a window for the tape. */
  .pill.skin-cassette {
    border-radius: 18px;
    background: linear-gradient(180deg, #2a2733, #16141c);
    box-shadow:
      0 10px 24px rgb(0 0 0 / 50%),
      inset 0 0 0 2px rgb(255 255 255 / 8%),
      inset 0 -6px 0 rgb(0 0 0 / 25%);
  }
  /* The label: a short stripe along the top, between the cover and the buttons, never across
     them (a full-width band cut through both, seen 2026-12-14). */
  .pill.skin-cassette::after {
    content: '';
    position: absolute;
    left: 30%;
    top: 6px;
    width: 40%;
    height: 5px;
    border-radius: 3px;
    background: color-mix(in srgb, var(--halo) 55%, #f3e7cf);
    opacity: 0.85;
    pointer-events: none;
  }
  .pill.skin-cassette::before {
    content: '';
    position: absolute;
    left: 50%;
    bottom: 7px;
    width: 34%;
    height: 9px;
    transform: translateX(-50%);
    border-radius: 3px;
    background: rgb(0 0 0 / 45%);
    box-shadow: inset 0 0 0 1px rgb(255 255 255 / 10%);
    pointer-events: none;
  }
  .skin-cassette .curtain,
  .skin-walkman .curtain {
    border-radius: 0;
  }
  /* Walkman: brushed silver, dark ink, a coloured stripe. */
  .pill.skin-walkman {
    --ink: #17161d;
    --ink-2: #4a4856;
    border-radius: 16px;
    background:
      /* The stripe runs along the bottom edge: down the right side it covered the menu. */
      linear-gradient(180deg, transparent 0 calc(100% - 5px), var(--halo) calc(100% - 5px)),
      repeating-linear-gradient(
        90deg,
        rgb(255 255 255 / 0%) 0 2px,
        rgb(255 255 255 / 10%) 2px 3px
      ),
      linear-gradient(180deg, #e6e7ee, #a9abb8);
    box-shadow:
      0 10px 24px rgb(0 0 0 / 50%),
      inset 0 1px 0 rgb(255 255 255 / 80%),
      inset 0 -2px 0 rgb(0 0 0 / 20%);
  }
  .skin-walkman .round.play {
    background: #17161d;
    color: #f4f2fa;
  }
  .skin-walkman .round.play svg .fill {
    fill: #f4f2fa;
  }
  .skin-walkman .menu {
    background: rgb(0 0 0 / 10%);
  }
  .skin-walkman .round:hover:not(:disabled) {
    background: rgb(0 0 0 / 10%);
  }
  .skin-walkman .round.play:hover:not(:disabled) {
    background: #000;
  }
  /* Crystal: icy, see-through, with light caught in its facets. */
  .pill.skin-crystal {
    background:
      linear-gradient(
        115deg,
        rgb(255 255 255 / 22%) 0 12%,
        transparent 12% 40%,
        rgb(255 255 255 / 10%) 40% 44%,
        transparent 44%
      ),
      linear-gradient(
        160deg,
        color-mix(in srgb, var(--halo) 40%, rgb(90 120 185 / 94%)),
        rgb(20 22 46 / 95%)
      );
    box-shadow:
      0 10px 24px rgb(0 0 0 / 40%),
      0 0 22px color-mix(in srgb, var(--halo) 45%, transparent),
      inset 0 0 0 1px rgb(255 255 255 / 45%),
      inset 0 1px 0 rgb(255 255 255 / 70%);
  }

  /* ── The card over the pill ────────────────────────────────────────────────────────────── */
  .card {
    flex: none;
    box-sizing: border-box;
    width: calc(100% - 24px);
    max-width: 440px;
    height: 216px;
    margin-bottom: 4px;
    display: flex;
    gap: 14px;
    padding: 14px;
    border-radius: 26px;
    /* Always on a solid base: with the Glass colour the card's words sat over whatever was
       behind the pill (seen 2026-12-14). */
    background:
      linear-gradient(160deg, rgb(255 255 255 / 9%), transparent 50%),
      linear-gradient(var(--shade), var(--shade)), #0b0a12;
    box-shadow:
      0 12px 30px rgb(0 0 0 / 45%),
      inset 0 1px 0 rgb(255 255 255 / 14%);
    color: #f4f2fa;
    -webkit-app-region: no-drag;
  }
  .card-cover {
    width: 150px;
    height: 150px;
    flex: none;
    align-self: center;
    border-radius: 18px;
    overflow: hidden;
    background: rgb(0 0 0 / 35%);
    box-shadow: 0 10px 24px rgb(0 0 0 / 45%);
    display: grid;
    place-items: center;
  }
  .card-cover img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .card-cover svg {
    width: 50%;
    height: 50%;
  }
  .card-side {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }
  .card-side > * {
    flex-shrink: 0;
  }
  .card-side p {
    margin: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .card-title {
    font-size: 15px;
    font-weight: 750;
  }
  .card-artist {
    font-size: 12px;
    color: rgb(244 242 250 / 65%);
  }
  .card-head {
    margin-top: 6px !important;
    font-size: 11px;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: rgb(244 242 250 / 50%);
  }
  .recent {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 1px;
  }
  .recent button {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 2px 6px 2px 2px;
    border-radius: 8px;
    font: inherit;
    font-size: 12px;
    color: inherit;
    text-align: left;
  }
  .recent button:hover {
    background: rgb(255 255 255 / 10%);
  }
  .recent img,
  .recent .blank {
    width: 18px;
    height: 18px;
    border-radius: 4px;
    flex: none;
    object-fit: cover;
    background: rgb(255 255 255 / 10%);
  }
  .r-title {
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .find {
    margin-top: auto;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 0 10px;
    height: 30px;
    border-radius: 999px;
    background: rgb(255 255 255 / 9%);
    box-shadow: inset 0 0 0 1px rgb(255 255 255 / 10%);
  }
  .find svg {
    width: 14px;
    height: 14px;
    flex: none;
    opacity: 0.7;
  }
  .find input {
    flex: 1;
    min-width: 0;
    border: 0;
    outline: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    font-size: 12px;
  }
  .find input::placeholder {
    color: rgb(244 242 250 / 50%);
  }
  .find:focus-within {
    box-shadow: inset 0 0 0 1.5px var(--halo);
  }
  .card-actions {
    display: flex;
    gap: 6px;
    margin-top: 6px;
  }
  .card-actions button {
    flex: none;
    white-space: nowrap;
    border-radius: 999px;
    padding: 5px 10px;
    font: inherit;
    font-size: 12px;
    font-weight: 650;
    background: rgb(255 255 255 / 10%);
    color: inherit;
  }
  .card-actions button:hover {
    background: rgb(255 255 255 / 18%);
  }
  .card-actions button.sleep.on {
    background: color-mix(in srgb, var(--halo) 45%, transparent);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--halo) 80%, transparent);
  }

  /* Entrances other than the curtains: the capsule itself moves. */
  .pill.animate.enter-pop {
    transition:
      transform calc(var(--speed) * 0.34) cubic-bezier(0.34, 1.56, 0.64, 1),
      opacity calc(var(--speed) * 0.22);
  }
  .pill.animate.enter-slide {
    transition:
      transform calc(var(--speed) * 0.34) cubic-bezier(0.2, 0.8, 0.2, 1),
      opacity calc(var(--speed) * 0.26);
  }
  .pill.animate.enter-fade {
    transition: opacity calc(var(--speed) * 0.26);
  }
  .pill.enter-pop:not(.shown) {
    transform: scale(0.6);
    opacity: 0;
  }
  .pill.enter-slide:not(.shown) {
    transform: translateY(26px);
    opacity: 0;
  }
  .pill.enter-fade:not(.shown) {
    opacity: 0;
  }

  /* The capsule filling up as the track plays ("The capsule fills up"). */
  .fill {
    position: absolute;
    inset: 0;
    transform-origin: left;
    background: linear-gradient(90deg, rgb(255 255 255 / 4%), rgb(255 255 255 / 13%));
    transition: transform 1s linear;
    pointer-events: none;
  }
  .line {
    position: absolute;
    left: 30px;
    right: 30px;
    bottom: 5px;
    height: 3px;
    border-radius: 999px;
    background: rgb(255 255 255 / 14%);
    overflow: hidden;
    pointer-events: none;
  }
  .line .done {
    display: block;
    height: 100%;
    transform-origin: left;
    background: var(--ink);
    border-radius: inherit;
    transition: transform 1s linear;
  }

  .art {
    position: relative;
    width: var(--art);
    height: var(--art);
    flex: none;
    border-radius: 50%;
    overflow: hidden;
    background: rgb(0 0 0 / 30%);
    box-shadow: inset 0 0 0 1px rgb(255 255 255 / 10%);
    -webkit-app-region: no-drag;
  }
  .art.rounded {
    border-radius: 14px;
  }
  .art.square {
    border-radius: 4px;
  }
  .art-layer {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
  }
  .art img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .art.spin img {
    animation: spin calc(var(--speed) * 14) linear infinite;
    animation-play-state: paused;
  }
  .playing .art.spin img {
    animation-play-state: running;
  }
  .art svg {
    width: 58%;
    height: 58%;
  }
  .art .moon {
    fill: var(--ink);
    stroke: none;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  .text {
    flex: 1;
    min-width: 0;
    display: grid;
  }
  .lines {
    grid-area: 1 / 1;
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
  }
  .title-box {
    overflow: hidden;
    white-space: nowrap;
    -webkit-mask-image: linear-gradient(90deg, #000 88%, transparent);
  }
  .title {
    display: inline-block;
    font-size: 14px;
    font-weight: var(--rs-title-weight, 650);
  }
  .large .title {
    font-size: 16px;
  }
  .title.marquee {
    animation: marquee var(--marquee-ms) ease-in-out 1.2s infinite alternate;
  }
  @keyframes marquee {
    0%,
    15% {
      transform: translateX(0);
    }
    85%,
    100% {
      transform: translateX(calc(-1 * var(--overflow)));
    }
  }
  .artist {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    font-size: 12px;
    color: var(--ink-2);
  }
  .large .artist {
    font-size: 13px;
  }
  .who {
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .time {
    flex: none;
    margin-left: auto;
    font-variant-numeric: tabular-nums;
    font-size: 11px;
    opacity: 0.85;
  }

  /* The playing indicator, in the style chosen under Customize → Motion. */
  .eq {
    display: flex;
    align-items: flex-end;
    gap: 2px;
    height: 11px;
    flex: none;
  }
  .eq i {
    width: 2.5px;
    height: 100%;
    border-radius: 2px;
    background: var(--ink);
    /* Stretched, not resized: a height animation laid out and repainted every frame (about
       25% of a low-end laptop's CPU, measured 2026-12-14); a transform is only composited. */
    transform: scaleY(0.35);
    transform-origin: bottom;
    animation: bounce calc(var(--speed) * 0.9) ease-in-out infinite;
  }
  .eq i:nth-child(2) {
    animation-delay: -0.3s;
  }
  .eq i:nth-child(3) {
    animation-delay: -0.6s;
  }
  .eq i:nth-child(4) {
    animation-delay: -0.15s;
  }
  .eq.wave {
    align-items: center;
  }
  .eq.wave i {
    transform-origin: center;
  }
  .eq.wave i {
    animation-name: wave;
  }
  .eq.dots {
    align-items: center;
  }
  .eq.dots i {
    width: 3px;
    height: 3px;
    border-radius: 50%;
    transform: none;
    animation-name: dot;
  }
  .eq.still i {
    animation: none;
    transform: scaleY(0.7);
  }
  @keyframes bounce {
    0%,
    100% {
      transform: scaleY(0.3);
    }
    50% {
      transform: scaleY(1);
    }
  }
  @keyframes wave {
    0%,
    100% {
      transform: scaleY(0.25);
    }
    50% {
      transform: scaleY(0.8);
    }
  }
  @keyframes dot {
    0%,
    100% {
      opacity: 0.3;
      transform: translateY(1px);
    }
    50% {
      opacity: 1;
      transform: translateY(-2px);
    }
  }

  .controls {
    display: flex;
    align-items: center;
    gap: 2px;
    flex: none;
  }
  .divider {
    width: 1px;
    height: 26px;
    margin: 0 6px;
    background: rgb(255 255 255 / 16%);
  }

  button {
    position: relative;
    overflow: hidden;
    -webkit-app-region: no-drag;
    display: grid;
    place-items: center;
    border: none;
    padding: 0;
    background: transparent;
    color: var(--ink);
    border-radius: 50%;
    cursor: pointer;
    transition:
      background-color 120ms,
      transform 160ms cubic-bezier(0.34, 1.56, 0.64, 1);
  }
  button:hover:not(:disabled) {
    background: rgb(255 255 255 / 12%);
  }
  .press button:active:not(:disabled) {
    transform: scale(0.88);
  }
  button:disabled {
    color: color-mix(in srgb, var(--ink) 35%, transparent);
    cursor: default;
  }
  button:focus-visible {
    outline: 2px solid var(--ink);
    outline-offset: -2px;
  }
  .round {
    width: 36px;
    height: 36px;
  }
  .round.small {
    width: 32px;
    height: 32px;
  }
  .large .round {
    width: 40px;
    height: 40px;
  }
  .round.play {
    width: 44px;
    height: 44px;
    background: var(--ink);
    color: var(--shade);
  }
  .large .round.play {
    width: 52px;
    height: 52px;
  }
  .compact .round.play {
    width: 40px;
    height: 40px;
  }
  .round.play:hover:not(:disabled) {
    background: #fff;
  }
  .round.play:disabled {
    background: rgb(255 255 255 / 14%);
    color: color-mix(in srgb, var(--ink) 45%, transparent);
  }
  svg {
    width: 18px;
    height: 18px;
    fill: none;
    stroke: currentcolor;
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .play svg {
    width: 20px;
    height: 20px;
  }
  svg .fill {
    fill: currentcolor;
    stroke: none;
  }
  /* Glass and black pills draw the play button's icon in their own dark, which is not a colour. */
  .pill .play svg .fill {
    fill: #121019;
  }

  /* The ≡ well at the capsule's right end: the reference's two white bars. */
  .menu {
    width: var(--art);
    height: var(--art);
    flex: none;
    background: rgb(255 255 255 / 10%);
    box-shadow: inset 0 0 0 1px rgb(255 255 255 / 10%);
  }
  .menu:hover {
    background: rgb(255 255 255 / 20%);
  }
  .burger {
    display: grid;
    gap: 6px;
  }
  .burger i {
    display: block;
    width: 22px;
    height: 3px;
    border-radius: 999px;
    background: var(--ink);
    transition: transform 200ms cubic-bezier(0.34, 1.56, 0.64, 1);
  }
  .menu:hover .burger i:first-child {
    transform: translateY(-1px) scaleX(0.8);
  }
  .menu:hover .burger i:last-child {
    transform: translateY(1px) scaleX(0.8);
  }
  .compact .burger i {
    width: 18px;
  }

  /* A ripple from where a button was pressed. */
  :global(.ripple) {
    position: absolute;
    border-radius: 50%;
    background: rgb(255 255 255 / 35%);
    transform: scale(0);
    animation: ripple 520ms ease-out forwards;
    pointer-events: none;
  }
  @keyframes ripple {
    to {
      transform: scale(1);
      opacity: 0;
    }
  }

  /* The volume, a moment after the wheel or a key changes it. */
  .volume {
    position: absolute;
    inset: 6px;
    z-index: 3;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 0 22px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--shade) 92%, #000);
    backdrop-filter: blur(6px);
    pointer-events: none;
  }
  .volume svg {
    width: 20px;
    height: 20px;
    flex: none;
  }
  .meter {
    flex: 1;
    height: 6px;
    border-radius: 999px;
    background: rgb(255 255 255 / 18%);
    overflow: hidden;
  }
  .meter span {
    display: block;
    height: 100%;
    background: var(--ink);
    border-radius: inherit;
    transition: width 120ms;
  }
  .level {
    min-width: 44px;
    text-align: right;
    font-size: 13px;
    font-weight: 650;
    font-variant-numeric: tabular-nums;
  }

  /* The curtains. Velvet folds in the capsule's colour, lit at the edges where they meet. */
  .curtain {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 50%;
    z-index: 4;
    pointer-events: none;
    background:
      repeating-linear-gradient(
        90deg,
        rgb(0 0 0 / 0%) 0 9px,
        rgb(0 0 0 / 35%) 9px 12px,
        rgb(255 255 255 / 5%) 12px 14px
      ),
      linear-gradient(180deg, color-mix(in srgb, var(--halo) 45%, #120a16), #050408);
  }
  .animate .curtain {
    transition: transform calc(var(--speed) * 0.42) cubic-bezier(0.7, 0, 0.3, 1);
  }
  .curtain.left {
    left: 0;
    transform: translateX(-102%);
    box-shadow: inset -2px 0 0 color-mix(in srgb, var(--halo) 80%, transparent);
  }
  .curtain.right {
    right: 0;
    transform: translateX(102%);
    box-shadow: inset 2px 0 0 color-mix(in srgb, var(--halo) 80%, transparent);
  }
  .curtain.shut {
    transform: translateX(0);
  }

  /* ── Your own shape (0.13.0) ───────────────────────────────────────────────────────── */

  /* The grips: thin bars of light along the top edge and sides, round knobs at the corners,
     there only while the pill is pointed at. They sit outside the capsule (which clips). */
  .grip {
    position: absolute;
    z-index: 3;
    opacity: 0;
    transition: opacity 160ms;
    -webkit-app-region: no-drag;
  }
  .grip.show {
    opacity: 1;
  }
  .grip::after {
    content: '';
    position: absolute;
    border-radius: 999px;
    background: rgb(255 255 255 / 55%);
    box-shadow: 0 0 0 1px rgb(0 0 0 / 25%);
  }
  .grip.top {
    left: 30%;
    right: 30%;
    top: -9px;
    height: 12px;
    cursor: ns-resize;
  }
  .grip.top::after {
    left: 50%;
    top: 4px;
    width: 36px;
    height: 4px;
    margin-left: -18px;
  }
  .grip.left,
  .grip.right {
    top: 22%;
    bottom: 22%;
    width: 12px;
    cursor: ew-resize;
  }
  .grip.left {
    left: -9px;
  }
  .grip.right {
    right: -9px;
  }
  .grip.left::after,
  .grip.right::after {
    top: 50%;
    left: 4px;
    width: 4px;
    height: min(28px, 60%);
    transform: translateY(-50%);
  }
  .grip.tl,
  .grip.tr {
    top: -9px;
    width: 18px;
    height: 18px;
  }
  .grip.tl {
    left: -9px;
    cursor: nwse-resize;
  }
  .grip.tr {
    right: -9px;
    cursor: nesw-resize;
  }
  /* The corners are handles without a mark: a knob would hang off the rounded corner. */
  .grip.tl::after,
  .grip.tr::after {
    display: none;
  }

  /* A narrow bar keeps what fits: the play button, then just the cover. */
  .pill.free.tight .controls .round:not(.play),
  .pill.free.tight .divider {
    display: none;
  }
  .pill.free.tiny {
    justify-content: center;
    gap: 6px;
  }
  .pill.free.tiny .controls,
  .pill.free.tiny .menu {
    display: none;
  }

  /* The card shapes: rounded corners instead of a capsule's ends. */
  .pill.shape-wide,
  .pill.shape-tall {
    display: block;
    padding: 0;
    border-radius: 30px;
  }
  .pill-wrap:has(.shape-wide) .halo,
  .pill-wrap:has(.shape-tall) .halo {
    border-radius: 30px;
  }
  .lay {
    position: absolute;
    inset: 0;
    display: grid;
    gap: 16px;
    padding: var(--pad);
    box-sizing: border-box;
  }
  .lay.wide {
    grid-template-columns: var(--art-size) minmax(0, 1fr);
    align-items: stretch;
  }
  .lay.tall {
    grid-template-rows: var(--art-size) minmax(0, 1fr);
    gap: 12px;
  }
  .big-art {
    position: relative;
    width: var(--art-size);
    height: var(--art-size);
    border-radius: 20px;
    overflow: hidden;
    background: rgb(255 255 255 / 8%);
    box-shadow: 0 10px 26px rgb(0 0 0 / 40%);
    display: grid;
    place-items: center;
    -webkit-app-region: no-drag;
  }
  .lay.tall .big-art {
    justify-self: center;
  }
  .big-art .art-layer {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
  }
  .big-art img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .big-art .mark {
    width: 42%;
    height: 42%;
  }
  .body {
    min-width: 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .lay.tall .body {
    text-align: center;
  }
  .meta {
    flex: none;
    min-width: 0;
    padding-right: 44px;
  }
  .lay.tall .meta {
    padding: 0 30px;
  }
  .meta p {
    margin: 0;
  }
  .c-title {
    font-size: 15px;
    font-weight: 750;
    line-height: 1.25;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .c-artist {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-top: 3px !important;
    font-size: 12.5px;
    color: var(--ink-2);
    white-space: nowrap;
    overflow: hidden;
  }
  .lay.tall .c-artist {
    justify-content: center;
  }
  .c-lyrics {
    flex: none;
    height: 58px;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 2px;
    overflow: hidden;
  }
  .c-lyrics p {
    margin: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    line-height: 1.3;
  }
  .c-lyrics .now {
    font-size: 14px;
    font-weight: 700;
  }
  .c-lyrics .dim {
    font-size: 12px;
    color: color-mix(in srgb, var(--ink) 45%, transparent);
    min-height: 1.3em;
  }
  .c-visual {
    flex: 1;
    min-height: 0;
    max-height: 120px;
  }
  .bar-visual {
    flex: none;
    width: min(120px, 18%);
    height: 26px;
  }
  .c-spacer {
    flex: 1;
  }
  .c-progress {
    flex: none;
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 11px;
    font-variant-numeric: tabular-nums;
    color: var(--ink-2);
  }
  .c-progress .track {
    flex: 1;
    height: 4px;
    border-radius: 999px;
    background: rgb(255 255 255 / 16%);
    overflow: hidden;
  }
  .c-progress .done {
    display: block;
    height: 100%;
    background: var(--ink);
    transform-origin: left;
    transition: transform 1s linear;
  }
  .c-controls {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    -webkit-app-region: no-drag;
  }
  .c-actions {
    flex: none;
    display: flex;
    flex-wrap: nowrap;
    justify-content: center;
    gap: 6px;
    overflow: hidden;
    -webkit-app-region: no-drag;
  }
  .c-actions button {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 26px;
    white-space: nowrap;
    border-radius: 999px;
    padding: 0 10px;
    font: inherit;
    font-size: 11.5px;
    font-weight: 650;
    background: rgb(255 255 255 / 10%);
    color: inherit;
  }
  .c-actions button:hover:not(:disabled) {
    background: rgb(255 255 255 / 18%);
  }
  .c-actions svg {
    width: 14px;
    height: 14px;
  }
  .c-actions.icons button {
    width: 34px;
    padding: 0;
    justify-content: center;
  }
  .c-actions.icons .lbl {
    display: none;
  }
  .c-controls > button {
    flex: none;
  }
  .c-actions button:disabled {
    opacity: 0.45;
  }
  .c-actions button.on {
    background: color-mix(in srgb, var(--halo) 45%, transparent);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--halo) 80%, transparent);
  }
  .menu.corner {
    position: absolute;
    top: 12px;
    right: 12px;
    width: 34px;
    height: 34px;
  }
  .menu.corner .burger {
    gap: 4px;
  }
  .menu.corner .burger i {
    width: 15px;
    height: 2.5px;
  }
</style>
