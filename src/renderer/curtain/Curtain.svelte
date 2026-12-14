<script lang="ts">
  import { onMount } from 'svelte'

  /*
   * The curtains over the whole window: they meet before the window folds into the pill or hides,
   * and part when it comes back. Main shows this view on top of every other, says which way to
   * move, and waits for `curtainDone` (with a backstop of its own).
   */

  const MS = 520
  const HOLD_MS = 260
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  let shut = $state(false)
  let animate = $state(true)
  let timer: ReturnType<typeof setTimeout> | null = null

  onMount(() =>
    window.bsc.onCurtain((mode) => {
      if (timer) clearTimeout(timer)
      if (mode === 'cover') {
        // Closed at once, with no movement: the window is about to appear behind them.
        animate = false
        shut = true
        return
      }
      animate = true
      // A frame for the starting position to land before the transition runs.
      requestAnimationFrame(() => {
        shut = mode === 'close'
        // Closing, hold a moment once they meet, so the mark between them is seen.
        const hold = mode === 'close' ? HOLD_MS : 0
        timer = setTimeout(() => window.bsc.curtainDone(), reduced ? 0 : MS + hold)
      })
    })
  )
</script>

<div class="curtains" class:animate class:shut aria-hidden="true">
  <div class="half left"><span class="tie"></span></div>
  <div class="half right"><span class="tie"></span></div>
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
    position: relative;
    height: 100%;
    overflow: hidden;
  }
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
      linear-gradient(
        180deg,
        color-mix(in srgb, var(--bsc-accent) 28%, #110914),
        color-mix(in srgb, var(--bsc-accent) 8%, #040306)
      );
  }
  .left {
    left: 0;
    transform: translateX(-101%);
    box-shadow:
      inset -3px 0 0 color-mix(in srgb, var(--bsc-accent) 75%, transparent),
      12px 0 40px rgb(0 0 0 / 60%);
  }
  .right {
    right: 0;
    transform: translateX(101%);
    box-shadow:
      inset 3px 0 0 color-mix(in srgb, var(--bsc-accent) 75%, transparent),
      -12px 0 40px rgb(0 0 0 / 60%);
  }
  .animate .half {
    transition: transform 520ms cubic-bezier(0.7, 0, 0.3, 1);
  }
  .shut .half {
    transform: translateX(0);
  }
  /* A gold-ish tie-back on each half, the way stage curtains are drawn. */
  .tie {
    position: absolute;
    top: 46%;
    width: 10px;
    height: 44px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--bsc-accent) 80%, #fff);
    opacity: 0.55;
  }
  .left .tie {
    right: 18px;
  }
  .right .tie {
    left: 18px;
  }
  .mark {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 56px;
    height: 56px;
    transform: translate(-50%, -50%) scale(0.6);
    opacity: 0;
    fill: var(--bsc-accent);
    filter: drop-shadow(0 0 14px var(--bsc-accent));
    transition:
      opacity 200ms,
      transform 300ms;
  }
  .shut .mark {
    opacity: 1;
    transform: translate(-50%, -50%) scale(1);
    transition-delay: 260ms;
  }
  @media (prefers-reduced-motion: reduce) {
    .animate .half,
    .mark {
      transition: none;
    }
  }
</style>
