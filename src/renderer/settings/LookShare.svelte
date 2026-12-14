<script lang="ts">
  import { onMount } from 'svelte'

  /*
   * Under the one-click looks: share a look (save it, copy it as text, load or paste one), and
   * pick your own picture for ReSound's icon. Main shows every dialog and touches every file.
   */

  let said = $state('')
  let icon = $state('')
  let timer: ReturnType<typeof setTimeout> | null = null

  async function share(how: 'save' | 'copy' | 'load' | 'paste'): Promise<void> {
    const answer = await window.bsc.lookShare(how)
    if (!answer) return
    said = answer
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => (said = ''), 3500)
  }

  onMount(() => {
    const stop = window.bsc.onCustomIconChanged((next) => {
      icon = next
    })
    void window.bsc.getCustomIcon().then((next) => (icon = next))
    return stop
  })
</script>

<div class="share" data-bsc-look-share>
  <div class="block">
    <h2 class="group">Share a look</h2>
    <p class="hint">Everything in Customize, as a file or a bit of text a friend can paste.</p>
    <div class="buttons">
      <button onclick={() => void share('copy')}>Copy this look</button>
      <button onclick={() => void share('paste')}>Paste a look</button>
      <button onclick={() => void share('save')}>Save to a file…</button>
      <button onclick={() => void share('load')}>Load from a file…</button>
    </div>
    {#if said}<p class="said" role="status">{said}</p>{/if}
  </div>
  <div class="block icon-block">
    <span class="preview">
      {#if icon}<img src={icon} alt="" />{:else}<svg viewBox="0 0 24 24" aria-hidden="true"
          ><path d="M15 3a9 9 0 1 0 6 15.5A7.5 7.5 0 0 1 15 3z" /></svg
        >{/if}
    </span>
    <div>
      <h2 class="group">Your own icon</h2>
      <p class="hint">
        A picture of yours in place of the moon: the sidebar, the curtains and the pill.
      </p>
      <button data-bsc-custom-icon onclick={() => void window.bsc.chooseCustomIcon()}
        >Choose a picture…</button
      >
    </div>
  </div>
</div>

<style>
  .share {
    display: grid;
    grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr);
    gap: 16px;
    margin: 8px 0 18px;
  }
  .block {
    padding: 16px;
    border-radius: 16px;
    background: var(--bsc-bg-hover);
    border: 1px solid var(--bsc-border);
  }
  .group {
    margin: 0 0 4px;
    font-size: 14px;
    font-weight: 700;
  }
  .hint {
    margin: 0 0 10px;
    font-size: 13px;
    color: var(--bsc-text-secondary);
  }
  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  button {
    font: inherit;
    font-size: 13px;
    padding: 6px 12px;
    border-radius: 999px;
    border: 1px solid var(--bsc-border);
    background: var(--bsc-bg-primary);
    color: var(--bsc-text-primary);
    cursor: default;
  }
  button:hover {
    border-color: var(--bsc-accent);
  }
  button:focus-visible {
    outline: 2px solid var(--bsc-focus);
    outline-offset: 1px;
  }
  .said {
    margin: 10px 0 0;
    font-size: 13px;
    color: var(--bsc-accent);
  }
  .icon-block {
    display: flex;
    gap: 14px;
    align-items: flex-start;
  }
  .preview {
    width: 56px;
    height: 56px;
    flex: none;
    border-radius: 50%;
    overflow: hidden;
    display: grid;
    place-items: center;
    background: color-mix(in srgb, var(--bsc-accent) 22%, transparent);
  }
  .preview img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .preview svg {
    width: 28px;
    height: 28px;
    fill: var(--bsc-accent);
  }
</style>
