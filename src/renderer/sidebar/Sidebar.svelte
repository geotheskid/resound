<script lang="ts">
  import { onMount } from 'svelte'
  import type { NavState } from '@shared/ipc'
  import type { NowPlaying } from '@shared/now-playing'
  import { routeForPath } from '@shared/sidebar'
  import type { Settings } from '@shared/settings-schema'
  import { DENSITY_ITEM, motionMs } from '@shared/look'
  import type { ListeningView } from '@shared/listening'
  import { markPath } from '@shared/look-extras'
  import { tickOnPress } from '../lib/clicks'
  import { startFrameClock } from '../lib/frame-clock'

  /*
   * Our navigation rail: a pill of dark glass at the window's left edge. Every entry is a page
   * load in SoundCloud's view (main checks the route id against src/shared/sidebar.ts), never a
   * click in SoundCloud's page. Its width says whether it shows names: main sizes the view from
   * `appearance.sidebar`, so the view needs no setting of its own.
   */

  type Item = { id: string; label: string; icon: string }

  // 24-unit line icons, drawn at 18px.
  const DISCOVER: Item[] = [
    {
      id: 'home',
      label: 'Home',
      icon: 'M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z'
    },
    { id: 'feed', label: 'Feed', icon: 'M5 6h14M5 12h14M5 18h9' },
    { id: 'search', label: 'Search', icon: 'M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14zM16 16l4 4' },
    { id: 'charts', label: 'Charts', icon: 'M6 20V11M12 20V5M18 20v-6' }
  ]
  const LIBRARY: Item[] = [
    { id: 'library', label: 'Library', icon: 'M5 4v16M10 4v16M15 5l4 14' },
    {
      id: 'likes',
      label: 'Likes',
      icon: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z'
    },
    {
      id: 'playlists',
      label: 'Playlists',
      icon: 'M4 6h12M4 11h12M4 16h7M17 14v6M17 20a2 2 0 1 1-2-2'
    },
    {
      id: 'albums',
      label: 'Albums',
      icon: 'M12 20a8 8 0 1 1 0-16 8 8 0 0 1 0 16zM12 13.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z'
    },
    {
      id: 'following',
      label: 'Following',
      icon: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20a6 6 0 0 1 12 0M17 8v6M14 11h6'
    },
    { id: 'history', label: 'History', icon: 'M12 20a8 8 0 1 0-8-8M4 12V7M4 12h5M12 8v4l3 2' }
  ]

  let nav = $state<NavState>({
    canGoBack: false,
    canGoForward: false,
    loading: false,
    path: ''
  })
  let nowPlaying = $state<NowPlaying | null>(null)
  let width = $state(window.innerWidth)
  const wide = $derived(width > 120)
  const current = $derived(routeForPath(nav.path))

  // Settings → Customize: how the rail is laid out and how it moves.
  let values = $state<Settings | null>(null)
  const systemReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const motion = $derived(systemReduced ? 'off' : (values?.['look.motion'] ?? 'full'))
  const speed = $derived(values?.['look.speed'] ?? 100)
  const itemHeight = $derived(DENSITY_ITEM[values?.['look.density'] ?? 'comfortable'])
  const gap = $derived(values?.['look.frameGap'] ?? 10)
  const onRight = $derived(values?.['look.sidebarSide'] === 'right')
  const headings = $derived(values?.['look.sidebarHeadings'] ?? true)
  const brand = $derived(values?.['look.sidebarBrand'] ?? true)
  const nowArt = $derived(values?.['look.sidebarNowPlaying'] ?? true)
  const sliding = $derived((values?.['look.sidebarIndicator'] ?? true) && motion !== 'off')
  const press = $derived((values?.['look.pressFeedback'] ?? true) && motion !== 'off')
  const equaliser = $derived(values?.['look.equaliser'] ?? 'bars')
  // 0.11.0: pinned pages and the artists you heard last, from Your listening.
  let listening = $state<ListeningView | null>(null)
  let customIcon = $state('')
  const moon = $derived(values?.['look.moon'] ?? 'moon')
  const pins = $derived(listening?.pins ?? [])
  const artists = $derived((listening?.stats.recentArtists ?? []).slice(0, wide ? 5 : 4))

  // The sliding highlight: it sits behind the current page's entry and glides to the next one.
  let scroller = $state<HTMLElement | null>(null)
  let indicator = $state<{ top: number; height: number } | null>(null)
  $effect(() => {
    void current
    void itemHeight
    void headings
    void wide
    if (!scroller) return
    requestAnimationFrame(() => {
      const el = scroller?.querySelector<HTMLElement>('.item.current')
      indicator = el ? { top: el.offsetTop, height: el.offsetHeight } : null
    })
  })

  // The playing bars move on one clock with any other loop here (lib/frame-clock.ts).
  onMount(() => startFrameClock())

  onMount(() => {
    const offTick = tickOnPress()
    const loadListening = (): void => {
      void window.bsc.getListening().then((v) => {
        if (v) listening = v
      })
    }
    const offListening = window.bsc.onListeningChanged(() => {
      loadListening()
    })
    loadListening()
    const offIcon = window.bsc.onCustomIconChanged((icon) => {
      customIcon = icon
    })
    void window.bsc.getCustomIcon().then((icon) => (customIcon = icon))
    const offSettings = window.bsc.onSettingsChanged((s) => {
      values = s
    })
    void window.bsc.getSettings().then((s) => (values = s))
    const offNav = window.bsc.onNavState((state) => {
      nav = state
    })
    const offNow = window.bsc.onNowPlaying((np) => {
      nowPlaying = np
    })
    void window.bsc.getNowPlaying().then((np) => (nowPlaying = np))
    const onResize = (): void => {
      width = window.innerWidth
    }
    window.addEventListener('resize', onResize)
    return () => {
      offTick()
      offListening()
      offIcon()
      offSettings()
      offNav()
      offNow()
      window.removeEventListener('resize', onResize)
    }
  })
</script>

{#snippet entry(item: Item)}
  <button
    class="item"
    class:current={current === item.id}
    aria-current={current === item.id ? 'page' : undefined}
    title={wide ? undefined : item.label}
    aria-label={item.label}
    data-bsc-sidebar-item={item.id}
    onclick={() => window.bsc.sidebarGo(item.id)}
  >
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d={item.icon} /></svg>
    {#if wide}<span>{item.label}</span>{/if}
  </button>
{/snippet}

<nav
  class="rail"
  class:wide
  class:right={onRight}
  class:press
  class:sliding
  class:still={motion === 'off'}
  style:--item-h={`${itemHeight}px`}
  style:--gap={`${gap}px`}
  style:--ms={`${motionMs(260, { motion, speed })}ms`}
  data-bsc-sidebar
  data-rs-glass
  aria-label="Pages"
>
  {#if brand}<div class="brand" data-bsc-sidebar-brand>
      {#if moon === 'custom' && customIcon}
        <img class="mark picture" src={customIcon} alt="" />
      {:else if moon !== 'moon'}
        <svg class="mark" viewBox="0 0 24 24" aria-hidden="true"
          ><path d={markPath(moon)} class="moon" /></svg
        >
      {:else}
        <svg class="mark" viewBox="0 0 48 48" aria-hidden="true">
          <defs>
            <mask id="moon">
              <rect width="48" height="48" fill="#fff" />
              <circle cx="25" cy="13" r="9" fill="#000" />
            </mask>
          </defs>
          <circle cx="19" cy="18" r="10" class="moon" mask="url(#moon)" />
          <rect x="10" y="31" width="4" height="9" rx="2" class="bar" />
          <rect x="17" y="27" width="4" height="13" rx="2" class="bar" />
          <rect x="24" y="30" width="4" height="10" rx="2" class="bar" />
          <rect x="31" y="25" width="4" height="15" rx="2" class="bar" />
        </svg>
      {/if}
      {#if wide}
        <div class="name">
          <span class="rank">#1 Skids</span>
          <span class="app">ReSound</span>
        </div>
      {/if}
    </div>{/if}

  <div class="scroll" bind:this={scroller}>
    {#if sliding && indicator}
      <span
        class="indicator"
        style:transform={`translateY(${indicator.top}px)`}
        style:height={`${indicator.height}px`}
        aria-hidden="true"
      ></span>
    {/if}
    {#if wide && headings}<p class="group">Discover</p>{:else if brand}<hr />{/if}
    {#each DISCOVER as item (item.id)}{@render entry(item)}{/each}
    {#if wide && headings}<p class="group">Your library</p>{:else}<hr />{/if}
    {#each LIBRARY as item (item.id)}{@render entry(item)}{/each}
    {#if pins.length > 0}
      {#if wide && headings}<p class="group">Pinned</p>{:else}<hr />{/if}
      {#each pins as pin (pin.url)}
        <button
          class="item"
          title={pin.title}
          aria-label={pin.title}
          data-bsc-sidebar-pin
          onclick={() => window.bsc.openPage(pin.url)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true"
            ><path d="M9 4h6l-1 5 4 3v2H6v-2l4-3zM12 14v6" /></svg
          >
          {#if wide}<span>{pin.title}</span>{/if}
        </button>
      {/each}
    {/if}
    {#if artists.length > 0}
      {#if wide && headings}<p class="group">Recently played artists</p>{:else}<hr />{/if}
      <div class="artists" class:column={!wide}>
        {#each artists as artist (artist.slug)}
          <button
            class="face"
            title={artist.name}
            aria-label={`Open ${artist.name}`}
            data-bsc-sidebar-artist
            onclick={() => window.bsc.openPage(`https://soundcloud.com/${artist.slug}`)}
          >
            {#if artist.artwork}<img
                src={artist.artwork}
                alt=""
                draggable="false"
              />{:else}<span class="initial">{artist.name.slice(0, 1)}</span>{/if}
          </button>
        {/each}
      </div>
    {/if}
  </div>

  <div class="tools">
    <div class="row">
      <button
        class="item"
        title="Lyrics"
        aria-label="Lyrics"
        data-bsc-sidebar-item="lyrics"
        onclick={() => window.bsc.toggleLyrics()}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true"
          ><path d="M5 7h14M5 12h10M5 17h6M18 14v6" /></svg
        >
      </button>
      <button
        class="item"
        title="Full-screen showcase"
        aria-label="Full-screen showcase"
        data-bsc-sidebar-item="showcase"
        onclick={() => window.bsc.openShowcase()}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
        </svg>
      </button>
      <button
        class="item pill"
        title="Pill player"
        aria-label="Fold into the pill player"
        data-bsc-sidebar-item="pill"
        onclick={() => window.bsc.toPill()}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="3" y="8" width="18" height="8" rx="4" />
          <path d="M10 10.5v3l2.6-1.5z" />
        </svg>
      </button>
      <button
        class="item"
        title="Settings"
        aria-label="Settings"
        data-bsc-sidebar-item="settings"
        onclick={() => window.bsc.toggleSettings()}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z" />
          <path
            d="M19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7 7 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.5-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z"
          />
        </svg>
      </button>
    </div>

    {#if nowPlaying}
      <button
        class="now"
        class:playing={nowPlaying.playing}
        title={`${nowPlaying.title} — ${nowPlaying.artist}`}
        aria-label={`Now playing: ${nowPlaying.title} by ${nowPlaying.artist}. Open the showcase`}
        data-bsc-sidebar-now
        onclick={() => window.bsc.openShowcase()}
      >
        {#if nowArt && nowPlaying.artwork}
          <span class="cover" aria-hidden="true">
            {#key nowPlaying.artwork}
              <img src={nowPlaying.artwork} alt="" draggable="false" />
            {/key}
            {#if equaliser !== 'off'}<span class="eq {equaliser} on-cover"
                ><i></i><i></i><i></i></span
              >{/if}
          </span>
        {:else if equaliser !== 'off'}
          <span class="eq {equaliser}" aria-hidden="true"><i></i><i></i><i></i></span>
        {/if}
        {#if wide}
          <span class="track">
            <span class="title">{nowPlaying.title}</span>
            <span class="artist">{nowPlaying.artist}</span>
          </span>
        {/if}
      </button>
    {/if}
  </div>
</nav>

<style>
  :global(html),
  :global(body) {
    margin: 0;
    height: 100%;
    /* Clear: the frame view under it is the window's colour (Customize → Frame colour). */
    background: transparent;
    overflow: hidden;
    font-family: var(--bsc-font);
    user-select: none;
  }
  :global(#app) {
    height: 100%;
  }

  .rail {
    box-sizing: border-box;
    height: calc(100% - 2 * var(--gap));
    margin: var(--gap) 0 var(--gap) var(--gap);
    width: calc(100% - 2 * var(--gap));
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 6px;
    padding: 12px 8px;
    border-radius: 32px;
    background:
      linear-gradient(160deg, rgb(255 255 255 / 6%), rgb(255 255 255 / 0%) 45%),
      color-mix(in srgb, var(--bsc-bg-primary) var(--rs-sidebar-glass, 88%), transparent);
    border: 1px solid var(--bsc-border);
    box-shadow:
      0 14px 40px rgb(0 0 0 / 50%),
      0 0 28px color-mix(in srgb, var(--bsc-accent) 14%, transparent),
      inset 0 1px 0 rgb(255 255 255 / 6%);
    color: var(--bsc-text-primary);
  }

  .rail.right {
    margin: var(--gap) var(--gap) var(--gap) 0;
  }
  .brand {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    padding: 4px 0 10px;
  }
  .wide .brand {
    justify-content: flex-start;
    padding-left: 6px;
  }
  .mark {
    width: 34px;
    height: 34px;
    flex: none;
    filter: drop-shadow(0 0 8px color-mix(in srgb, var(--bsc-accent) 60%, transparent));
  }
  .mark .moon {
    fill: var(--bsc-text-primary);
  }
  .mark .bar {
    fill: var(--bsc-accent);
  }
  .name {
    display: flex;
    flex-direction: column;
    line-height: 1.1;
    min-width: 0;
  }
  .rank {
    font-size: 11px;
    font-weight: 800;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--bsc-accent);
  }
  .app {
    font-size: 15px;
    font-weight: 700;
    letter-spacing: 0.01em;
  }

  .scroll {
    position: relative;
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 3px;
    scrollbar-width: none;
  }
  .group {
    margin: 10px 0 4px 14px;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--bsc-text-secondary);
  }
  hr {
    width: 28px;
    margin: 8px auto;
    border: none;
    border-top: 1px solid var(--bsc-border);
  }

  .item {
    position: relative;
    z-index: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 12px;
    height: var(--item-h);
    flex: none;
    padding: 0 12px;
    border: 1px solid transparent;
    border-radius: 999px;
    background: transparent;
    color: var(--bsc-text-secondary);
    font: inherit;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    transition:
      background-color 140ms,
      color 140ms,
      box-shadow 140ms,
      transform 160ms cubic-bezier(0.34, 1.56, 0.64, 1);
  }
  .press .item:active,
  .press .now:active {
    transform: scale(0.94);
  }
  .item svg {
    transition: transform var(--ms) cubic-bezier(0.34, 1.56, 0.64, 1);
  }
  .rail:not(.still) .item:hover svg {
    transform: scale(1.12);
  }
  /* The sliding highlight, drawn once behind the entries; the current entry then wears none. */
  .indicator {
    position: absolute;
    left: 0;
    right: 0;
    top: 0;
    border-radius: 999px;
    background: color-mix(in srgb, var(--bsc-accent) 16%, transparent);
    box-shadow:
      inset 0 0 0 1px color-mix(in srgb, var(--bsc-accent) 38%, transparent),
      0 0 18px color-mix(in srgb, var(--bsc-accent) 22%, transparent);
    transition:
      transform var(--ms) cubic-bezier(0.34, 1.3, 0.64, 1),
      height var(--ms);
    pointer-events: none;
  }
  .sliding .item.current {
    background: transparent;
    border-color: transparent;
    box-shadow: none;
  }
  .wide .item {
    justify-content: flex-start;
  }
  .item:hover {
    background: var(--bsc-bg-hover);
    color: var(--bsc-text-primary);
  }
  .item:focus-visible {
    outline: 2px solid var(--bsc-focus);
    outline-offset: -2px;
  }
  .item.current {
    color: var(--bsc-accent);
    background: color-mix(in srgb, var(--bsc-accent) 16%, transparent);
    border-color: color-mix(in srgb, var(--bsc-accent) 38%, transparent);
    box-shadow: 0 0 18px color-mix(in srgb, var(--bsc-accent) 22%, transparent);
  }
  .item svg {
    width: 18px;
    height: 18px;
    flex: none;
    fill: none;
    stroke: currentcolor;
    stroke-width: 1.7;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .item span {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .tools {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding-top: 10px;
    border-top: 1px solid var(--bsc-border);
  }
  /* The tools: round buttons, side by side on the wide rail, stacked on the narrow one. */
  .row {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
  }
  .wide .row {
    flex-direction: row;
    justify-content: space-between;
    padding: 0 4px;
  }
  .row .item {
    width: 40px;
    height: 40px;
    padding: 0;
    justify-content: center;
  }
  /* The narrow rail stacks everything, so it packs a little tighter to keep every page in view. */
  .rail:not(.wide) .item {
    height: calc(var(--item-h) - 2px);
  }
  .rail:not(.wide) .row {
    gap: 2px;
  }
  .rail:not(.wide) .row .item {
    width: 38px;
    height: calc(var(--item-h) - 2px);
  }
  .rail:not(.wide) hr {
    margin: 5px auto;
  }
  .rail:not(.wide) .brand {
    padding: 2px 0 4px;
  }
  .rail:not(.wide) .tools {
    padding-top: 6px;
  }

  .now {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    margin-top: 6px;
    min-height: 44px;
    padding: 6px 12px;
    border-radius: 999px;
    border: 1px solid color-mix(in srgb, var(--bsc-accent) 35%, transparent);
    background: color-mix(in srgb, var(--bsc-accent) 12%, transparent);
    color: var(--bsc-text-primary);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  .wide .now {
    justify-content: flex-start;
  }
  .now:focus-visible {
    outline: 2px solid var(--bsc-focus);
    outline-offset: -2px;
  }
  .track {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .track .title {
    font-size: 13px;
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .track .artist {
    font-size: 12px;
    color: var(--bsc-text-secondary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .eq {
    display: flex;
    align-items: flex-end;
    gap: 2px;
    width: 14px;
    height: 14px;
    flex: none;
  }
  .eq i {
    width: 3px;
    height: 100%;
    border-radius: 2px;
    background: var(--bsc-accent);
    /* Stretched, never resized: a height animation lays out and repaints every frame. */
    transform: scaleY(0.3);
    transform-origin: bottom;
  }
  .playing .eq i {
    animation: bounce 0.9s ease-in-out infinite;
  }
  .playing .eq.wave i {
    animation-name: wave;
  }
  .eq.wave,
  .eq.dots {
    align-items: center;
  }
  .eq.wave i {
    transform-origin: center;
  }
  .eq.dots i {
    width: 3px;
    height: 3px;
    border-radius: 50%;
    transform: none;
  }
  .playing .eq.dots i {
    animation-name: dot;
  }
  .still .playing .eq i {
    animation: none;
    transform: scaleY(0.7);
  }
  @keyframes wave {
    0%,
    100% {
      transform: scaleY(0.25);
    }
    50% {
      transform: scaleY(0.85);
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
  /* The playing cover, round, with the equaliser over it. */
  .cover {
    position: relative;
    width: 32px;
    height: 32px;
    flex: none;
    border-radius: 50%;
    overflow: hidden;
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--bsc-accent) 45%, transparent);
  }
  .cover img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    animation: cover-in var(--ms) ease-out;
  }
  .eq.on-cover {
    position: absolute;
    inset: 0;
    width: auto;
    height: auto;
    padding: 9px;
    justify-content: center;
    background: rgb(0 0 0 / 45%);
  }
  .eq.on-cover i {
    background: #fff;
  }
  @keyframes cover-in {
    from {
      opacity: 0;
      transform: scale(1.15);
    }
  }
  .playing .eq i:nth-child(2) {
    animation-delay: -0.3s;
  }
  .playing .eq i:nth-child(3) {
    animation-delay: -0.6s;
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
  @media (prefers-reduced-motion: reduce) {
    .playing .eq i {
      animation: none;
      transform: scaleY(0.7);
    }
  }
  /* Recently played artists: round faces in a row, or a column on the narrow rail. */
  .artists {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    padding: 4px 6px 8px;
  }
  .artists.column {
    flex-direction: column;
    align-items: center;
    padding: 4px 0 8px;
  }
  .face {
    width: 34px;
    height: 34px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    overflow: hidden;
    background: color-mix(in srgb, var(--bsc-accent) 25%, transparent);
    box-shadow: 0 0 0 2px transparent;
    transition:
      box-shadow 160ms,
      transform 160ms;
    cursor: pointer;
  }
  .face:hover {
    box-shadow: 0 0 0 2px var(--bsc-accent);
    transform: scale(1.08);
  }
  .face:focus-visible {
    outline: 2px solid var(--bsc-focus);
    outline-offset: 2px;
  }
  .face img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .initial {
    display: grid;
    place-items: center;
    height: 100%;
    font-size: 14px;
    font-weight: 700;
    color: var(--bsc-text-primary);
  }
  .mark.picture {
    border-radius: 50%;
    object-fit: cover;
  }
</style>
