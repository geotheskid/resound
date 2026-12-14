<script lang="ts">
  import { onMount, tick } from 'svelte'
  import type { Settings } from '@shared/settings-schema'
  import { motionMs } from '@shared/look'

  /*
   * What plays over the whole window as it folds into the pill, hides, or comes back: stage
   * curtains by default, or a fade, an iris, a slide, a zoom or blinds (Settings → Customize →
   * Motion → Opening and closing). Main shows this view on top of every other, says which way to
   * move, and waits for `curtainDone` (with a backstop of its own).
   */

  const BLINDS = 8
  const systemReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  let values = $state<Settings | null>(null)
  let artworkColour = $state<string | null>(null)
  let shut = $state(false)
  let animate = $state(true)
  let timer: ReturnType<typeof setTimeout> | null = null
  let root = $state<HTMLElement | null>(null)

  const style = $derived(values?.['look.curtain'] ?? 'curtains')
  const look = $derived({
    motion: systemReduced ? ('off' as const) : (values?.['look.motion'] ?? 'full'),
    speed: values?.['look.speed'] ?? 100
  })
  const moveMs = $derived(style === 'none' ? 0 : motionMs(style === 'fade' ? 380 : 520, look))
  const tint = $derived(
    values?.['look.curtainColour'] === 'black'
      ? '#0b0a10'
      : values?.['look.curtainColour'] === 'artwork' && artworkColour
        ? artworkColour
        : 'var(--bsc-accent)'
  )

  onMount(() => {
    const offSettings = window.bsc.onSettingsChanged((s) => {
      values = s
    })
    const offColour = window.bsc.onArtworkColour((c) => {
      artworkColour = c
    })
    void window.bsc.getSettings().then((s) => (values = s))
    void window.bsc.getArtworkColour().then((c) => (artworkColour = c))
    const offCurtain = window.bsc.onCurtain((mode) => {
      if (timer) clearTimeout(timer)
      if (mode === 'cover') {
        // Closed at once, with no movement: the window is about to appear behind them.
        animate = false
        shut = true
        return
      }
      void move(mode)
    })
    /** Part or close them. Opening first draws them shut, then waits for the window to show. */
    async function move(mode: 'open' | 'close'): Promise<void> {
      if (mode === 'open') {
        // 'open' comes right after 'cover', as the window appears: without a painted shut
        // state to start from, the curtains were already apart before anyone saw them.
        animate = false
        shut = true
        await tick()
        void root?.offsetHeight
        await new Promise((resolve) => setTimeout(resolve, 60))
      }
      animate = true
      await tick()
      void root?.offsetHeight
      // A frame for the starting position to land before the transition runs.
      requestAnimationFrame(() => {
        shut = mode === 'close'
        // Closing, hold a moment once covered, so the mark in the middle is seen.
        const hold = mode === 'close' && moveMs > 0 && (values?.['look.curtainMark'] ?? true)
        timer = setTimeout(
          () => window.bsc.curtainDone(),
          moveMs + (hold ? motionMs(260, look) : 0)
        )
      })
    }

    return () => {
      offSettings()
      offColour()
      offCurtain()
    }
  })
</script>

<div
  bind:this={root}
  class="curtains {style}"
  class:animate={animate && moveMs > 0}
  class:shut
  style:--tint={tint}
  style:--ms={`${moveMs}ms`}
  aria-hidden="true"
>
  {#if style === 'curtains'}
    <div class="half left"><span class="tie"></span></div>
    <div class="half right"><span class="tie"></span></div>
  {:else if style === 'blinds'}
    {#each { length: BLINDS } as _, i (i)}
      <div class="slat" style:--i={i} style:--n={BLINDS}></div>
    {/each}
  {:else}
    <div class="sheet"></div>
  {/if}
  {#if values?.['look.curtainMark'] ?? true}
    <svg class="mark" viewBox="0 0 48 48">
      <mask id="m"
        ><rect width="48" height="48" fill="#fff" /><circle
          cx="27"
          cy="18"
          r="9"
          fill="#000"
        /></mask
      >
      <circle cx="21" cy="23" r="11" mask="url(#m)" />
    </svg>
  {/if}
</div>

<style>
  :global(html),
  :global(body) {
    margin: 0;
    height: 100%;
    background: transparent;
    overflow: hidden;
  }
  :global(#app) {
    height: 100%;
  }

  .curtains {
    --velvet: linear-gradient(
      180deg,
      color-mix(in srgb, var(--tint) 28%, #110914),
      color-mix(in srgb, var(--tint) 8%, #040306)
    );
    position: relative;
    height: 100%;
    overflow: hidden;
  }

  /* ── Stage curtains: two velvet halves that meet in the middle ─────────────────────────── */
  .half {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 50.5%;
    background:
      radial-gradient(120% 60% at 50% 0%, rgb(255 255 255 / 6%), transparent 60%),
      repeating-linear-gradient(
        90deg,
        rgb(0 0 0 / 0%) 0 22px,
        rgb(0 0 0 / 40%) 22px 30px,
        rgb(255 255 255 / 4%) 30px 34px
      ),
      var(--velvet);
  }
  .left {
    left: 0;
    transform: translateX(-101%);
    box-shadow:
      inset -3px 0 0 color-mix(in srgb, var(--tint) 75%, transparent),
      12px 0 40px rgb(0 0 0 / 60%);
  }
  .right {
    right: 0;
    transform: translateX(101%);
    box-shadow:
      inset 3px 0 0 color-mix(in srgb, var(--tint) 75%, transparent),
      -12px 0 40px rgb(0 0 0 / 60%);
  }
  .animate .half {
    transition: transform var(--ms) cubic-bezier(0.7, 0, 0.3, 1);
  }
  .shut .half {
    transform: translateX(0);
  }
  /* A tie-back on each half, the way stage curtains are drawn. */
  .tie {
    position: absolute;
    top: 46%;
    width: 10px;
    height: 44px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--tint) 80%, #fff);
    opacity: 0.55;
  }
  .left .tie {
    right: 18px;
  }
  .right .tie {
    left: 18px;
  }

  /* ── One sheet: fade, iris, slide or zoom ───────────────────────────────────────────────── */
  .sheet {
    position: absolute;
    inset: 0;
    background:
      radial-gradient(
        80% 70% at 50% 40%,
        color-mix(in srgb, var(--tint) 18%, transparent),
        transparent
      ),
      var(--velvet);
  }
  .fade .sheet,
  .none .sheet {
    opacity: 0;
  }
  .iris .sheet {
    clip-path: circle(0% at 50% 50%);
  }
  .slide .sheet {
    transform: translateY(-101%);
    box-shadow: 0 12px 40px rgb(0 0 0 / 60%);
  }
  .zoom .sheet {
    opacity: 0;
    transform: scale(1.18);
  }
  .shut .sheet {
    opacity: 1;
    clip-path: circle(75% at 50% 50%);
    transform: none;
  }
  .fade.animate .sheet {
    transition: opacity var(--ms) ease;
  }
  .iris.animate .sheet {
    transition: clip-path var(--ms) cubic-bezier(0.7, 0, 0.3, 1);
  }
  .slide.animate .sheet {
    transition: transform var(--ms) cubic-bezier(0.7, 0, 0.3, 1);
  }
  .zoom.animate .sheet {
    transition:
      opacity var(--ms) ease,
      transform var(--ms) cubic-bezier(0.2, 0.8, 0.2, 1);
  }

  /* ── Blinds: slats that turn shut one after another ─────────────────────────────────────── */
  .slat {
    position: absolute;
    left: 0;
    right: 0;
    top: calc(100% / var(--n) * var(--i));
    height: calc(100% / var(--n) + 1px);
    background: var(--velvet);
    background-size: 100% calc(100% * var(--n));
    background-position: 0 calc(100% / (var(--n) - 1) * var(--i));
    box-shadow: inset 0 -1px 0 color-mix(in srgb, var(--tint) 35%, transparent);
    transform: scaleY(0);
    transform-origin: top;
  }
  .blinds.animate .slat {
    transition: transform calc(var(--ms) * 0.6) cubic-bezier(0.7, 0, 0.3, 1);
    transition-delay: calc(var(--ms) * 0.4 / var(--n) * var(--i));
  }
  .shut .slat {
    transform: scaleY(1);
  }

  /* ── The moon between them ──────────────────────────────────────────────────────────────── */
  .mark {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 56px;
    height: 56px;
    transform: translate(-50%, -50%) scale(0.6);
    opacity: 0;
    fill: var(--tint);
    filter: drop-shadow(0 0 14px var(--tint));
  }
  .animate .mark {
    transition:
      opacity 200ms,
      transform 300ms;
  }
  .shut .mark {
    opacity: 1;
    transform: translate(-50%, -50%) scale(1);
  }
  .animate.shut .mark {
    transition-delay: var(--ms);
  }
  .none .mark {
    display: none;
  }
</style>
