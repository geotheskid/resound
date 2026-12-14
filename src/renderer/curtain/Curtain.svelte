<script lang="ts">
  import { onMount, tick } from 'svelte'
  import type { Settings } from '@shared/settings-schema'
  import { motionMs } from '@shared/look'
  import { markPath } from '@shared/look-extras'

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
  let dying = $state(false)
  let customIcon = $state('')
  const pattern = $derived(values?.['look.curtainPattern'] ?? 'velvet')
  const moon = $derived(values?.['look.moon'] ?? 'moon')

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
    const offIcon = window.bsc.onCustomIconChanged((icon) => {
      customIcon = icon
    })
    void window.bsc.getCustomIcon().then((icon) => (customIcon = icon))
    const offCurtain = window.bsc.onCurtain((mode) => {
      if (timer) clearTimeout(timer)
      if (mode === 'death') {
        // Return by Death: a crimson flash over everything, and back.
        dying = false
        requestAnimationFrame(() => {
          dying = true
          timer = setTimeout(() => {
            dying = false
            window.bsc.curtainDone()
          }, 1300)
        })
        return
      }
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
      offIcon()
    }
  })
</script>

<div
  bind:this={root}
  class="curtains {style} pattern-{pattern}"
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
    {#if moon === 'custom' && customIcon}
      <img class="mark picture" src={customIcon} alt="" />
    {:else}
      <svg class="mark" viewBox="0 0 24 24"><path d={markPath(moon)} /></svg>
    {/if}
  {/if}
</div>
{#if dying}
  <div class="death" aria-hidden="true">
    <svg viewBox="0 0 24 24"><path d={markPath('moon')} /></svg>
  </div>
{/if}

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
  .mark.picture {
    border-radius: 50%;
    object-fit: cover;
  }

  /* ── What the curtains are made of (Customize → Curtain pattern) ────────────────────────── */
  .pattern-ice .half,
  .pattern-ice .sheet,
  .pattern-ice .slat {
    background:
      repeating-linear-gradient(
        60deg,
        rgb(255 255 255 / 0%) 0 18px,
        rgb(220 240 255 / 9%) 18px 20px
      ),
      repeating-linear-gradient(
        -60deg,
        rgb(255 255 255 / 0%) 0 18px,
        rgb(220 240 255 / 9%) 18px 20px
      ),
      linear-gradient(180deg, color-mix(in srgb, var(--tint) 30%, #142236), #050a14);
  }
  .pattern-flames .half,
  .pattern-flames .sheet,
  .pattern-flames .slat {
    background:
      radial-gradient(40px 90px at 20% 100%, rgb(255 120 40 / 45%), transparent 70%),
      radial-gradient(50px 120px at 60% 100%, rgb(255 60 80 / 40%), transparent 70%),
      radial-gradient(36px 80px at 85% 100%, rgb(255 170 60 / 40%), transparent 70%),
      linear-gradient(0deg, color-mix(in srgb, var(--tint) 35%, #2a0608), #050205 70%);
    background-size:
      160px 100%,
      200px 100%,
      140px 100%,
      100% 100%;
  }
  .pattern-stars .half,
  .pattern-stars .sheet,
  .pattern-stars .slat {
    background:
      radial-gradient(circle at 20% 30%, #fff 0 1px, transparent 2px),
      radial-gradient(circle at 70% 60%, rgb(255 255 255 / 80%) 0 1px, transparent 2px),
      radial-gradient(
        circle at 45% 85%,
        color-mix(in srgb, var(--tint) 80%, #fff) 0 1.5px,
        transparent 2.5px
      ),
      linear-gradient(180deg, color-mix(in srgb, var(--tint) 22%, #0a0820), #030208);
    background-size:
      90px 90px,
      130px 130px,
      170px 170px,
      100% 100%;
  }
  /* Roses: drawn, a big bloom and a bud per tile with their leaves; the second layer is the
     same tile half-offset, so no row of roses lines up. */
  .pattern-roses .half,
  .pattern-roses .sheet,
  .pattern-roses .slat {
    background:
      url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='96' height='96' viewBox='0 0 96 96'%3E %3Cg transform='translate(30 34)'%3E %3Cpath d='M-4 10 C-16 14 -22 22 -20 26 C-12 26 -6 20 -4 10z' fill='%233f7a52' opacity='.55'/%3E %3Cpath d='M6 10 C16 16 24 16 26 12 C20 6 12 6 6 10z' fill='%233f7a52' opacity='.5'/%3E %3Ccircle r='13' fill='%23c22f58' opacity='.75'/%3E %3Cpath d='M-12 -2 A12 12 0 0 1 8 -10 A9 9 0 0 1 10 6 A8 8 0 0 1 -6 9 A6 6 0 0 1 -6 -2 A4.5 4.5 0 0 1 3 -2 A3 3 0 0 1 0 3' fill='none' stroke='%23ff8fb0' stroke-width='1.6' stroke-linecap='round' opacity='.9'/%3E %3C/g%3E %3Cg transform='translate(76 78) scale(.62)'%3E %3Ccircle r='13' fill='%23d63a66' opacity='.6'/%3E %3Cpath d='M-12 -2 A12 12 0 0 1 8 -10 A9 9 0 0 1 10 6 A8 8 0 0 1 -6 9 A6 6 0 0 1 -6 -2 A4.5 4.5 0 0 1 3 -2 A3 3 0 0 1 0 3' fill='none' stroke='%23ffa3c0' stroke-width='2' stroke-linecap='round' opacity='.85'/%3E %3C/g%3E %3C/svg%3E"),
      url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='96' height='96' viewBox='0 0 96 96'%3E %3Cg transform='translate(30 34)'%3E %3Cpath d='M-4 10 C-16 14 -22 22 -20 26 C-12 26 -6 20 -4 10z' fill='%233f7a52' opacity='.55'/%3E %3Cpath d='M6 10 C16 16 24 16 26 12 C20 6 12 6 6 10z' fill='%233f7a52' opacity='.5'/%3E %3Ccircle r='13' fill='%23c22f58' opacity='.75'/%3E %3Cpath d='M-12 -2 A12 12 0 0 1 8 -10 A9 9 0 0 1 10 6 A8 8 0 0 1 -6 9 A6 6 0 0 1 -6 -2 A4.5 4.5 0 0 1 3 -2 A3 3 0 0 1 0 3' fill='none' stroke='%23ff8fb0' stroke-width='1.6' stroke-linecap='round' opacity='.9'/%3E %3C/g%3E %3Cg transform='translate(76 78) scale(.62)'%3E %3Ccircle r='13' fill='%23d63a66' opacity='.6'/%3E %3Cpath d='M-12 -2 A12 12 0 0 1 8 -10 A9 9 0 0 1 10 6 A8 8 0 0 1 -6 9 A6 6 0 0 1 -6 -2 A4.5 4.5 0 0 1 3 -2 A3 3 0 0 1 0 3' fill='none' stroke='%23ffa3c0' stroke-width='2' stroke-linecap='round' opacity='.85'/%3E %3C/g%3E %3C/svg%3E"),
      linear-gradient(180deg, color-mix(in srgb, var(--tint) 25%, #2a0716), #07020a);
    background-size:
      96px 96px,
      132px 132px,
      100% 100%;
    background-position:
      0 0,
      48px 60px,
      0 0;
  }
  .pattern-clockwork .half,
  .pattern-clockwork .sheet,
  .pattern-clockwork .slat {
    background:
      repeating-radial-gradient(
        circle at 50% 50%,
        rgb(255 210 120 / 0%) 0 14px,
        rgb(255 210 120 / 16%) 14px 16px
      ),
      linear-gradient(180deg, color-mix(in srgb, var(--tint) 25%, #1e1406), #060403);
    background-size:
      110px 110px,
      100% 100%;
  }

  /* Return by Death. */
  .death {
    position: fixed;
    inset: 0;
    display: grid;
    place-items: center;
    background: radial-gradient(circle, rgb(150 0 20 / 92%), rgb(20 0 4 / 98%));
    animation: death 1.25s ease-in-out forwards;
  }
  .death svg {
    width: 90px;
    height: 90px;
    fill: #ff3348;
    filter: drop-shadow(0 0 24px #ff3348);
    animation: death-mark 1.25s ease-out forwards;
  }
  @keyframes death {
    0% {
      opacity: 0;
    }
    18%,
    55% {
      opacity: 1;
    }
    100% {
      opacity: 0;
    }
  }
  @keyframes death-mark {
    from {
      transform: scale(1.6) rotate(-20deg);
      opacity: 0;
    }
    30% {
      opacity: 1;
    }
    to {
      transform: scale(0.8) rotate(0);
    }
  }
</style>
