<script lang="ts">
  import type { Settings } from '@shared/settings-schema'
  import { CAPSULE_ACCENTS, type PresetAccent } from '@shared/capsule'
  import { LOOK_PRESETS, isPresetOn, presetValues, type LookPreset } from '@shared/look-presets'

  /*
   * One-click looks at the top of Settings → Customize: each card is a little window drawn in
   * that preset's colours, frame and corners. Choosing one writes all of its settings at once
   * (setSettings), so the page restyles once.
   */

  let { values }: { values: Settings } = $props()
  let busy = $state('')

  async function choose(preset: LookPreset): Promise<void> {
    busy = preset.id
    try {
      await window.bsc.setSettings(presetValues(preset))
    } finally {
      busy = ''
    }
  }

  /** The preview's colours: the preset's accent, or a sleeve's for "Match the artwork". */
  function look(preset: LookPreset): string {
    const v = { ...presetValues(preset) } as Partial<Settings>
    const accent = v['appearance.capsuleAccent'] ?? 'emilia'
    const [a, b] =
      accent === 'artwork'
        ? ['#ff8a5c', '#6fa8ff']
        : (CAPSULE_ACCENTS[accent as PresetAccent] ?? CAPSULE_ACCENTS.emilia)
    const gap = Math.max(2, Math.round(Number(v['look.frameGap'] ?? 10) / 2.5))
    const radius = Math.round(Number(v['look.pageRadius'] ?? 22) / 2.6)
    const tile = Math.round(Number(v['look.tileRadius'] ?? 14) / 3)
    const frame =
      v['look.frameColour'] === 'tint'
        ? `linear-gradient(160deg, color-mix(in srgb, ${a} 22%, #050507), #050507)`
        : v['look.frameColour'] === 'glow'
          ? `radial-gradient(70% 60% at 0% 0%, color-mix(in srgb, ${a} 45%, transparent), transparent), radial-gradient(70% 60% at 100% 100%, color-mix(in srgb, ${b} 40%, transparent), transparent), #050507`
          : '#050507'
    const page =
      v['look.pageBackground'] === 'artwork'
        ? `linear-gradient(180deg, color-mix(in srgb, ${a} 55%, #0b0a10), #0b0a10 75%)`
        : v['look.pageBackground'] === 'aurora'
          ? `radial-gradient(60% 50% at 25% 30%, color-mix(in srgb, ${a} 45%, transparent), transparent), radial-gradient(60% 50% at 80% 70%, color-mix(in srgb, ${b} 35%, transparent), transparent), #0b0a10`
          : v['look.pageBackground'] === 'tint'
            ? `linear-gradient(180deg, color-mix(in srgb, ${a} 22%, #0b0a10), #0b0a10)`
            : '#0b0a10'
    return [
      `--a: ${a}`,
      `--b: ${b}`,
      `--gap: ${gap}px`,
      `--radius: ${radius}px`,
      `--tile: ${tile}px`,
      `--frame: ${frame}`,
      `--page: ${page}`
    ].join('; ')
  }
</script>

<div class="presets" role="radiogroup" aria-label="Looks" data-bsc-look-presets>
  {#each LOOK_PRESETS as preset (preset.id)}
    {@const on = isPresetOn(preset, values)}
    <button
      class="preset"
      class:on
      role="radio"
      aria-checked={on}
      aria-busy={busy === preset.id}
      data-bsc-look-preset={preset.id}
      onclick={() => choose(preset)}
    >
      <span class="picture" style={look(preset)} aria-hidden="true">
        <span class="rail"><i></i><i></i><i></i></span>
        <span class="page">
          <span class="search"></span>
          <span class="row"><b></b><b></b><b></b></span>
          <span class="bar"><span class="play"></span><span class="line"></span></span>
        </span>
      </span>
      <span class="name">{preset.name}</span>
      <span class="what">{preset.description}</span>
    </button>
  {/each}
</div>

<style>
  .presets {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
    gap: 14px;
    margin: 0 0 22px;
  }
  .preset {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 4px;
    padding: 6px 6px 10px;
    border: 2px solid transparent;
    border-radius: calc(var(--bsc-radius-card, 10px) + 6px);
    background: transparent;
    color: var(--bsc-text-primary);
    font: inherit;
    text-align: left;
    cursor: pointer;
    transition:
      border-color 160ms,
      transform 160ms cubic-bezier(0.2, 0.8, 0.2, 1),
      background-color 160ms;
  }
  .preset:hover {
    background: var(--bsc-bg-hover);
    transform: translateY(-2px);
  }
  .preset:active {
    transform: scale(0.98);
  }
  .preset.on {
    border-color: var(--bsc-accent);
  }
  .preset:focus-visible {
    outline: 2px solid var(--bsc-focus);
    outline-offset: 2px;
  }
  .preset[aria-busy='true'] {
    opacity: 0.6;
  }

  /* The little window: frame, rail and a rounded page with three covers and a play bar. */
  .picture {
    display: flex;
    gap: var(--gap);
    height: 88px;
    padding: var(--gap);
    border-radius: var(--bsc-radius-card, 10px);
    background: var(--frame);
    box-shadow: inset 0 0 0 1px rgb(255 255 255 / 8%);
    overflow: hidden;
  }
  .rail {
    display: flex;
    flex-direction: column;
    gap: 5px;
    width: 18px;
    padding: 6px 4px;
    border-radius: 999px;
    background: rgb(255 255 255 / 5%);
    box-shadow: inset 0 0 0 1px rgb(255 255 255 / 7%);
  }
  .rail i {
    display: block;
    height: 4px;
    border-radius: 999px;
    background: rgb(255 255 255 / 30%);
  }
  .rail i:first-child {
    background: var(--a);
  }
  .page {
    position: relative;
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 6px;
    border-radius: var(--radius);
    background: var(--page);
  }
  .search {
    height: 7px;
    width: 60%;
    border-radius: 999px;
    background: rgb(255 255 255 / 10%);
  }
  .row {
    display: flex;
    gap: 5px;
  }
  .row b {
    flex: 1;
    aspect-ratio: 1;
    border-radius: var(--tile);
    background: linear-gradient(135deg, color-mix(in srgb, var(--a) 70%, #fff), var(--b));
    opacity: 0.85;
  }
  .row b:nth-child(2) {
    background: linear-gradient(135deg, #4d4a60, #1b1a24);
  }
  .bar {
    position: absolute;
    left: 6px;
    right: 6px;
    bottom: 5px;
    display: flex;
    align-items: center;
    gap: 5px;
    height: 12px;
    padding: 0 4px;
    border-radius: 999px;
    background: rgb(255 255 255 / 8%);
  }
  .play {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--a);
    box-shadow: 0 0 6px var(--a);
  }
  .line {
    flex: 1;
    height: 2px;
    border-radius: 999px;
    background: linear-gradient(90deg, var(--a) 55%, rgb(255 255 255 / 15%) 55%);
  }
  .name {
    margin-top: 6px;
    font-size: 13px;
    font-weight: 650;
  }
  .what {
    font-size: 12px;
    color: var(--bsc-text-secondary);
    line-height: 1.35;
  }
  @media (prefers-reduced-motion: reduce) {
    .preset {
      transition: none;
    }
  }
</style>
