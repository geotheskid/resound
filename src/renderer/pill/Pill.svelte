<script lang="ts">
  import { onMount } from 'svelte'
  import type { NowPlaying } from '@shared/now-playing'

  /*
   * The pill player: one glass capsule floating over every app. It shows what SoundCloud is
   * playing and presses the same media controls as the tray. Its curtains part when it appears
   * and meet before it goes, whether it is folding away or opening the full window.
   */

  let nowPlaying = $state<NowPlaying | null>(null)
  // 'closed' -> 'opening' -> 'open' -> 'closing' -> 'closed'
  let curtain = $state<'closed' | 'opening' | 'open' | 'closing'>('closed')
  let afterClose: (() => void) | null = null
  let timer: ReturnType<typeof setTimeout> | null = null

  const CURTAIN_MS = 420
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  function open(): void {
    if (timer) clearTimeout(timer)
    curtain = 'closed'
    // One frame closed, then part them, so the transition has a start to run from.
    requestAnimationFrame(() => {
      curtain = 'opening'
      timer = setTimeout(() => (curtain = 'open'), reduced ? 0 : CURTAIN_MS)
    })
  }

  function close(then: () => void): void {
    if (curtain === 'closing') return
    if (timer) clearTimeout(timer)
    afterClose = then
    curtain = 'closing'
    timer = setTimeout(
      () => {
        curtain = 'closed'
        afterClose?.()
        afterClose = null
      },
      reduced ? 0 : CURTAIN_MS
    )
  }

  onMount(() => {
    const offShown = window.bsc.onPillShown(() => {
      open()
    })
    // Hide and Quit from the right-click menu: the curtains meet, then main acts.
    const offClosing = window.bsc.onPillClosing((action) => {
      close(() => window.bsc.pillDone(action))
    })
    const offNow = window.bsc.onNowPlaying((np) => {
      nowPlaying = np
    })
    void window.bsc.getNowPlaying().then((np) => (nowPlaying = np))
    return () => {
      offShown()
      offClosing()
      offNow()
    }
  })

  const shut = $derived(curtain === 'closed' || curtain === 'closing')
</script>

<div class="stage">
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div
    class="pill"
    data-bsc-pill
    class:playing={nowPlaying?.playing}
    oncontextmenu={(event) => {
      event.preventDefault()
      window.bsc.pillMenu()
    }}
  >
    <div class="art" aria-hidden="true">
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

    <div class="text">
      {#if nowPlaying}
        <span class="title">{nowPlaying.title}</span>
        <span class="artist">{nowPlaying.artist}</span>
      {:else}
        <span class="title">ReSound</span>
        <span class="artist">Nothing playing</span>
      {/if}
    </div>

    <div class="controls">
      <button
        class="round"
        title="Previous"
        aria-label="Previous track"
        disabled={!nowPlaying}
        onclick={() => window.bsc.pillPlayback('previous')}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true"
          ><path d="M7 6v12" /><path d="M18 6.5v11L9.5 12z" class="fill" /></svg
        >
      </button>
      <button
        class="round play"
        title={nowPlaying?.playing ? 'Pause' : 'Play'}
        aria-label={nowPlaying?.playing ? 'Pause' : 'Play'}
        disabled={!nowPlaying}
        onclick={() => window.bsc.pillPlayback('playPause')}
      >
        {#if nowPlaying?.playing}
          <svg viewBox="0 0 24 24" aria-hidden="true"
            ><rect x="7" y="6" width="3.5" height="12" rx="1.2" class="fill" /><rect
              x="13.5"
              y="6"
              width="3.5"
              height="12"
              rx="1.2"
              class="fill"
            /></svg
          >
        {:else}
          <svg viewBox="0 0 24 24" aria-hidden="true"
            ><path d="M8.5 5.8v12.4L18.5 12z" class="fill" /></svg
          >
        {/if}
      </button>
      <button
        class="round"
        title="Next"
        aria-label="Next track"
        disabled={!nowPlaying}
        onclick={() => window.bsc.pillPlayback('next')}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true"
          ><path d="M17 6v12" /><path d="M6 6.5v11l8.5-5.5z" class="fill" /></svg
        >
      </button>
    </div>

    <!-- The capsule's own button, as drawn in the reference: two bars in a round, lighter well. -->
    <button
      class="menu"
      title="Open ReSound (right-click the pill for more)"
      aria-label="Open ReSound"
      data-bsc-pill-expand
      onclick={() => close(() => window.bsc.pillDone('expand'))}
    >
      <span class="bars" aria-hidden="true"><i></i><i></i></span>
    </button>

    <!-- The curtains: two velvet halves that meet in the middle, inside the capsule's shape. -->
    <div class="curtain left" class:shut aria-hidden="true"></div>
    <div class="curtain right" class:shut aria-hidden="true"></div>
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

  /* The capsule: solid, in the accent's own deep shade, lit from the top like the reference. */
  .pill {
    --ink: #f4f2fa;
    --ink-2: color-mix(in srgb, #f4f2fa 62%, transparent);
    --shade: color-mix(in srgb, var(--bsc-accent) 44%, #0a0910);
    position: relative;
    box-sizing: border-box;
    width: 440px;
    height: 76px;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 0 10px;
    border-radius: 999px;
    overflow: hidden;
    background:
      linear-gradient(180deg, rgb(255 255 255 / 10%), rgb(255 255 255 / 0%) 55%), var(--shade);
    box-shadow:
      0 10px 24px rgb(0 0 0 / 50%),
      inset 0 1px 0 rgb(255 255 255 / 14%),
      inset 0 -1px 0 rgb(0 0 0 / 30%);
    color: var(--ink);
    -webkit-app-region: drag;
  }

  .art {
    width: 56px;
    height: 56px;
    flex: none;
    border-radius: 50%;
    overflow: hidden;
    background: rgb(0 0 0 / 30%);
    box-shadow: inset 0 0 0 1px rgb(255 255 255 / 10%);
    display: grid;
    place-items: center;
  }
  .art img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    animation: spin 14s linear infinite;
    animation-play-state: paused;
  }
  .playing .art img {
    animation-play-state: running;
  }
  .art svg {
    width: 38px;
    height: 38px;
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
    display: flex;
    flex-direction: column;
    gap: 3px;
  }
  .title {
    font-size: 14px;
    font-weight: 650;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .artist {
    font-size: 12px;
    color: var(--ink-2);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .controls {
    display: flex;
    align-items: center;
    gap: 2px;
    flex: none;
  }

  button {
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
      transform 120ms;
  }
  button:hover:not(:disabled) {
    background: rgb(255 255 255 / 12%);
  }
  button:active:not(:disabled) {
    transform: scale(0.92);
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
  .round.play {
    width: 44px;
    height: 44px;
    background: var(--ink);
    color: var(--shade);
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

  /* The ≡ well at the capsule's right end: the reference's two white bars. */
  .menu {
    width: 56px;
    height: 56px;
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
  }

  /* The curtains. Velvet folds in the capsule's colour, lit at the edges where they meet. */
  .curtain {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 50%;
    z-index: 2;
    pointer-events: none;
    background:
      repeating-linear-gradient(
        90deg,
        rgb(0 0 0 / 0%) 0 9px,
        rgb(0 0 0 / 35%) 9px 12px,
        rgb(255 255 255 / 5%) 12px 14px
      ),
      linear-gradient(180deg, color-mix(in srgb, var(--bsc-accent) 45%, #120a16), #050408);
    transition: transform 420ms cubic-bezier(0.7, 0, 0.3, 1);
  }
  .curtain.left {
    left: 0;
    transform: translateX(-102%);
    box-shadow: inset -2px 0 0 color-mix(in srgb, var(--bsc-accent) 80%, transparent);
  }
  .curtain.right {
    right: 0;
    transform: translateX(102%);
    box-shadow: inset 2px 0 0 color-mix(in srgb, var(--bsc-accent) 80%, transparent);
  }
  .curtain.shut {
    transform: translateX(0);
  }
  @media (prefers-reduced-motion: reduce) {
    .curtain {
      transition: none;
    }
  }
</style>
