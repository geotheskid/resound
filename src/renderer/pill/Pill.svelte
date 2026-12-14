<script lang="ts">
  import { onMount } from 'svelte'
  import { fade, fly, scale } from 'svelte/transition'
  import { cubicOut } from 'svelte/easing'
  import type { NowPlaying } from '@shared/now-playing'
  import type { Settings } from '@shared/settings-schema'
  import { formatClock } from '@shared/showcase'
  import { motionMs } from '@shared/look'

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

  onMount(() => {
    const offShown = window.bsc.onPillShown(() => {
      open()
    })
    // Its right-click menu (Open, Hide, Quit) and the shortcut: it goes, then main acts.
    const offClosing = window.bsc.onPillClosing((action) => {
      close(() => window.bsc.pillDone(action))
    })
    const offNow = window.bsc.onNowPlaying((np) => {
      nowPlaying = np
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
        ? 'rgb(18 17 26 / 82%)'
        : colour === 'artwork' && artworkColour
          ? `color-mix(in srgb, ${artworkColour} 48%, #0a0910)`
          : 'color-mix(in srgb, var(--bsc-accent) 44%, #0a0910)'
  )
  const halo = $derived(
    colour === 'artwork' && artworkColour ? artworkColour : 'var(--bsc-accent)'
  )
</script>

<div
  class="stage"
  style:--shade={shade}
  style:--halo={halo}
  style:--opacity={(values?.['pill.opacity'] ?? 100) / 100}
  style:--speed={`${ms(1000)}ms`}
>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div
    class="pill {size} enter-{entrance}"
    class:shown
    class:animate={look.motion !== 'off'}
    class:playing={nowPlaying?.playing}
    class:glow={values?.['pill.glow'] ?? true}
    class:pulse={(values?.['look.playingPulse'] ?? true) && look.motion === 'full'}
    class:press={(values?.['look.pressFeedback'] ?? true) && look.motion !== 'off'}
    data-bsc-pill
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

    <div
      class="art {values?.['pill.artShape'] ?? 'circle'}"
      class:spin={(values?.['pill.artSpin'] ?? true) &&
        (values?.['pill.artShape'] ?? 'circle') === 'circle' &&
        look.motion === 'full'}
      aria-hidden="true"
      ondblclick={() => close(() => window.bsc.pillDone('expand'))}
    >
      {#key nowPlaying?.artwork ?? ''}
        <div class="art-layer" in:fade={{ duration: ms(380) }} out:fade={{ duration: ms(380) }}>
          {#if nowPlaying?.artwork}
            <img src={nowPlaying.artwork} alt="" draggable="false" />
          {:else}
            <svg viewBox="0 0 48 48">
              <mask id="m"
                ><rect width="48" height="48" fill="#fff" /><circle
                  cx="27"
                  cy="18"
                  r="9"
                  fill="#000"
                /></mask
              >
              <circle cx="21" cy="23" r="11" class="moon" mask="url(#m)" />
            </svg>
          {/if}
        </div>
      {/key}
    </div>

    {#if size !== 'compact'}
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
                bind:this={titleText}>{nowPlaying ? nowPlaying.title : 'ReSound'}</span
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
              <span class="who">{nowPlaying ? nowPlaying.artist : 'Nothing playing'}</span>
              {#if nowPlaying && (values?.['pill.time'] ?? true) && nowPlaying.duration > 0}
                <span class="time"
                  >{formatClock(nowPlaying.elapsed)} / {formatClock(nowPlaying.duration)}</span
                >
              {/if}
            </span>
          </div>
        {/key}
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
      {#if size === 'large'}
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
      <span class="bars" aria-hidden="true"><i></i><i></i></span>
    </button>

    {#if progressStyle === 'line' && nowPlaying}
      <span class="line" aria-hidden="true"
        ><span class="done" style:transform={`scaleX(${progress})`}></span></span
      >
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

    <!-- The curtains: two velvet halves that meet in the middle, inside the capsule's shape. -->
    {#if entrance === 'curtains'}
      <div class="curtain left" class:shut={!shown} aria-hidden="true"></div>
      <div class="curtain right" class:shut={!shown} aria-hidden="true"></div>
    {/if}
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
    display: grid;
    place-items: center;
  }

  /* The capsule: solid, in its colour's deep shade, lit from the top like the reference. */
  .pill {
    --ink: #f4f2fa;
    --ink-2: color-mix(in srgb, #f4f2fa 62%, transparent);
    --h: 76px;
    --art: 56px;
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
    width: 300px;
    gap: 8px;
    padding: 0 9px;
    justify-content: space-between;
  }
  .pill.large {
    --h: 96px;
    --art: 72px;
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
  .pill.glow.pulse.playing {
    animation: breathe calc(var(--speed) * 3) ease-in-out infinite;
  }
  @keyframes breathe {
    0%,
    100% {
      box-shadow:
        0 10px 24px rgb(0 0 0 / 50%),
        0 0 14px color-mix(in srgb, var(--halo) 28%, transparent),
        inset 0 1px 0 rgb(255 255 255 / 14%),
        inset 0 -1px 0 rgb(0 0 0 / 30%);
    }
    50% {
      box-shadow:
        0 10px 24px rgb(0 0 0 / 50%),
        0 0 22px color-mix(in srgb, var(--halo) 55%, transparent),
        inset 0 1px 0 rgb(255 255 255 / 14%),
        inset 0 -1px 0 rgb(0 0 0 / 30%);
    }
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
    width: 68%;
    height: 68%;
  }
  .art .moon {
    fill: var(--ink);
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
    height: 35%;
    border-radius: 2px;
    background: var(--ink);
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
    animation-name: wave;
  }
  .eq.dots {
    align-items: center;
  }
  .eq.dots i {
    width: 3px;
    height: 3px;
    border-radius: 50%;
    animation-name: dot;
  }
  .eq.still i {
    animation: none;
    height: 70%;
  }
  @keyframes bounce {
    0%,
    100% {
      height: 30%;
    }
    50% {
      height: 100%;
    }
  }
  @keyframes wave {
    0%,
    100% {
      height: 25%;
    }
    50% {
      height: 80%;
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
  .bars {
    display: grid;
    gap: 6px;
  }
  .bars i {
    display: block;
    width: 22px;
    height: 3px;
    border-radius: 999px;
    background: var(--ink);
    transition: transform 200ms cubic-bezier(0.34, 1.56, 0.64, 1);
  }
  .menu:hover .bars i:first-child {
    transform: translateY(-1px) scaleX(0.8);
  }
  .menu:hover .bars i:last-child {
    transform: translateY(1px) scaleX(0.8);
  }
  .compact .bars i {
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
</style>
