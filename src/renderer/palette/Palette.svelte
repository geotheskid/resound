<script lang="ts">
  import { onMount, tick } from 'svelte'
  import { searchPalette, type PaletteCommand } from '@shared/palette'
  import { clickSound } from '../lib/clicks'

  let query = $state('')
  let chosen = $state(0)
  let input = $state<HTMLInputElement | null>(null)
  let open = $state(false)
  // What was run lately, newest first, kept in this view's own storage (ids only).
  const RECENT_KEY = 'resound.palette.recent'
  let recent = $state<string[]>(readRecent())
  const results = $derived<PaletteCommand[]>(searchPalette(query, 9, recent))

  function readRecent(): string[] {
    try {
      const raw: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]')
      return Array.isArray(raw)
        ? raw.filter((x): x is string => typeof x === 'string').slice(0, 8)
        : []
    } catch {
      return []
    }
  }

  function remember(id: string): void {
    if (id === 'search') return
    recent = [id, ...recent.filter((r) => r !== id)].slice(0, 8)
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(recent))
    } catch {
      // Storage refused: recent commands are only a convenience.
    }
  }

  $effect(() => {
    // A new query starts at the top of its results.
    void query
    chosen = 0
  })

  onMount(() => {
    const stop = window.bsc.onPaletteOpened(() => {
      query = ''
      chosen = 0
      open = false
      void tick().then(() => {
        open = true
        input?.focus()
      })
    })
    open = true
    input?.focus()
    return stop
  })

  function run(command: PaletteCommand | undefined): void {
    if (!command) return
    clickSound()
    remember(command.id)
    window.bsc.paletteRun(command.id, command.kind === 'search' ? query : '')
  }

  function onkeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault()
      window.bsc.paletteClose()
    } else if (event.key === 'ArrowDown') {
      event.preventDefault()
      chosen = (chosen + 1) % results.length
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      chosen = (chosen - 1 + results.length) % results.length
    } else if (event.key === 'Enter') {
      event.preventDefault()
      run(results[chosen])
    }
  }

  const ICONS: Record<PaletteCommand['kind'], string> = {
    page: 'M4 5h16v14H4zM4 9h16',
    action: 'M8 5l11 7-11 7z',
    look: 'M12 3a9 9 0 1 0 0 18c1 0 1.6-.8 1.6-1.7 0-1.1-.9-1.4-.9-2.5 0-1 .8-1.8 1.8-1.8H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3z',
    settings: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 2v3M12 19v3M2 12h3M19 12h3',
    set: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
    search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4'
  }
</script>

<!-- The scrim closes it, like a click outside any dialog of ours. -->
<button
  class="scrim"
  class:open
  aria-label="Close the command palette"
  onclick={() => window.bsc.paletteClose()}
></button>
<div
  class="box"
  class:open
  data-bsc-palette
  data-rs-glass
  role="dialog"
  aria-label="Command palette"
>
  <div class="field">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS.search} /></svg>
    <input
      bind:this={input}
      bind:value={query}
      {onkeydown}
      placeholder="Type a page, an action, a look or something to search"
      aria-label="Command"
      aria-controls="results"
      aria-activedescendant={`r-${chosen}`}
      spellcheck="false"
      autocomplete="off"
    />
    <kbd>Esc</kbd>
  </div>
  <ul id="results" role="listbox">
    {#each results as command, i (command.id)}
      <li
        id={`r-${i}`}
        role="option"
        aria-selected={i === chosen}
        class:chosen={i === chosen}
        onpointermove={() => (chosen = i)}
      >
        <button tabindex="-1" onclick={() => run(command)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[command.kind]} /></svg>
          <span class="label">{command.label}</span>
          {#if command.hint}<span class="hint">{command.hint}</span>{/if}
        </button>
      </li>
    {/each}
  </ul>
  <p class="foot"><kbd>↑</kbd><kbd>↓</kbd> to move · <kbd>Enter</kbd> to run</p>
</div>

<style>
  :global(html),
  :global(body) {
    margin: 0;
    height: 100%;
    background: transparent;
    overflow: hidden;
    font-family: var(--bsc-font);
    zoom: var(--rs-ui-scale, 1);
  }
  .scrim {
    position: fixed;
    inset: 0;
    border: 0;
    padding: 0;
    background: rgb(0 0 0 / 45%);
    opacity: 0;
    transition: opacity 160ms ease;
    cursor: default;
  }
  .scrim.open {
    opacity: 1;
  }
  .box {
    position: fixed;
    left: 50%;
    top: 12vh;
    width: min(620px, calc(100vw - 48px));
    transform: translate(-50%, -10px) scale(0.98);
    opacity: 0;
    transition:
      opacity 180ms ease,
      transform 220ms cubic-bezier(0.2, 0.9, 0.3, 1.2);
    box-sizing: border-box;
    padding: 10px;
    border-radius: 22px;
    background:
      linear-gradient(160deg, rgb(255 255 255 / 7%), transparent 45%),
      color-mix(in srgb, var(--bsc-bg-primary) 98%, transparent);
    border: 1px solid var(--bsc-border);
    box-shadow:
      0 12px 40px rgb(0 0 0 / 35%),
      0 2px 8px rgb(0 0 0 / 20%),
      0 0 40px color-mix(in srgb, var(--bsc-accent) 18%, transparent);
    color: var(--bsc-text-primary);
  }
  .box.open {
    opacity: 1;
    transform: translate(-50%, 0) scale(1);
  }
  .field {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 4px 10px 10px;
    border-bottom: 1px solid var(--bsc-border);
  }
  .field svg {
    width: 18px;
    height: 18px;
    flex: none;
    fill: none;
    stroke: var(--bsc-accent);
    stroke-width: 1.8;
    stroke-linecap: round;
  }
  input {
    flex: 1;
    min-width: 0;
    border: 0;
    outline: 0;
    background: transparent;
    color: var(--bsc-text-primary);
    font: inherit;
    font-size: 15px;
    padding: 8px 0;
  }
  input::placeholder {
    color: var(--bsc-text-secondary);
  }
  ul {
    list-style: none;
    margin: 6px 0 0;
    padding: 0;
    max-height: 380px;
    overflow-y: auto;
  }
  li button {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 9px 12px;
    border: 0;
    border-radius: 12px;
    background: transparent;
    color: inherit;
    font: inherit;
    font-size: 14px;
    text-align: left;
    cursor: default;
  }
  li.chosen button {
    background: color-mix(in srgb, var(--bsc-accent) 18%, transparent);
    box-shadow: inset 3px 0 0 var(--bsc-accent);
  }
  li svg {
    width: 15px;
    height: 15px;
    flex: none;
    fill: none;
    stroke: currentcolor;
    stroke-width: 1.6;
    stroke-linecap: round;
    stroke-linejoin: round;
    opacity: 0.8;
  }
  .label {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .hint {
    flex: none;
    font-size: 12px;
    color: var(--bsc-text-secondary);
  }
  .foot {
    margin: 8px 12px 2px;
    font-size: 12px;
    color: var(--bsc-text-secondary);
  }
  kbd {
    display: inline-block;
    min-width: 14px;
    padding: 1px 5px;
    margin: 0 2px;
    border: 1px solid var(--bsc-border);
    border-radius: 6px;
    font: inherit;
    font-size: 11px;
    text-align: center;
    color: var(--bsc-text-secondary);
  }
  @media (prefers-reduced-motion: reduce) {
    .box,
    .scrim {
      transition: none;
    }
  }
</style>
