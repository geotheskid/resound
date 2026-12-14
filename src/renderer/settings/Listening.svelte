<script lang="ts">
  import { onMount } from 'svelte'
  import {
    ACHIEVEMENTS,
    durationWords,
    folderMosaic,
    type ListeningStats,
    type ListeningView,
    type Play,
    type TrackRef
  } from '@shared/listening'

  /*
   * Settings → Your listening: what you play in ReSound, kept on this computer only
   * (main/listening.ts). Wrapped and the stats, the history with your stars and notes, your
   * folders, pinned pages, hidden artists and achievements. Every change goes to main as a
   * `listeningAction`, checked there; nothing here writes a file.
   */

  type Tab = 'wrapped' | 'history' | 'rated' | 'folders' | 'badges' | 'hidden'
  const TABS: [Tab, string][] = [
    ['wrapped', 'Wrapped'],
    ['history', 'History'],
    ['rated', 'Stars and notes'],
    ['folders', 'Folders'],
    ['badges', 'Achievements'],
    ['hidden', 'Pins and hidden']
  ]

  let view = $state<ListeningView | null>(null)
  let tab = $state<Tab>('wrapped')
  let span = $state<'month' | 'year' | 'stats'>('month')
  let newFolder = $state('')
  let editing = $state('')
  let noteText = $state('')
  let confirmClear = $state(false)

  const stats = $derived<ListeningStats | null>(view ? view[span] : null)
  const weekMax = $derived(Math.max(1, ...(stats?.week.map((d) => d.seconds) ?? [1])))
  const hourMax = $derived(Math.max(1, ...(stats?.hours ?? [1])))
  const earnedCount = $derived(view ? Object.keys(view.earned).length : 0)
  const topArtist = $derived(stats?.topArtists[0] ?? null)

  function load(): void {
    void window.bsc.getListening().then((v) => {
      if (v) view = v
    })
  }

  onMount(() => {
    const stop = window.bsc.onListeningChanged(() => {
      load()
    })
    load()
    return stop
  })

  const act = (action: Parameters<typeof window.bsc.listeningAction>[0]): void =>
    window.bsc.listeningAction(action)

  function rate(url: string, stars: number): void {
    const current = view?.ratings[url] ?? 0
    act({ kind: 'rate', url, stars: current === stars ? 0 : stars })
  }

  function startNote(url: string): void {
    editing = url
    noteText = view?.notes[url] ?? ''
  }

  function saveNote(): void {
    if (!editing) return
    act({ kind: 'note', url: editing, text: noteText })
    editing = ''
  }

  function createFolder(event: SubmitEvent): void {
    event.preventDefault()
    if (!newFolder.trim()) return
    act({ kind: 'folder-create', name: newFolder })
    newFolder = ''
  }

  function when(ms: number): string {
    const d = new Date(ms)
    const today = new Date()
    const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    if (d.toDateString() === today.toDateString()) return `Today, ${time}`
    const yesterday = new Date(today.getTime() - 86_400_000)
    if (d.toDateString() === yesterday.toDateString()) return `Yesterday, ${time}`
    return `${d.toLocaleDateString([], { day: 'numeric', month: 'short' })}, ${time}`
  }

  function dayName(day: string): string {
    const [y, m, d] = day.split('-').map(Number)
    return new Date(y ?? 2000, (m ?? 1) - 1, d ?? 1).toLocaleDateString([], {
      weekday: 'short'
    })
  }

  const rated = $derived(
    view
      ? Object.values(view.tracks).sort(
          (a, b) => (view?.ratings[b.url] ?? 0) - (view?.ratings[a.url] ?? 0)
        )
      : []
  )

  /** The busiest hour, in words. */
  const peakHour = $derived.by(() => {
    if (!stats || stats.plays === 0) return ''
    const hour = stats.hours.indexOf(Math.max(...stats.hours))
    // eslint-disable-next-line svelte/prefer-svelte-reactivity -- a local date, only formatted
    const d = new Date()
    d.setHours(hour, 0, 0, 0)
    return d.toLocaleTimeString([], { hour: 'numeric' })
  })

  async function shareWrapped(): Promise<void> {
    if (!stats || !view) return
    const canvas = document.createElement('canvas')
    canvas.width = 1080
    canvas.height = 1350
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const accent =
      getComputedStyle(document.documentElement).getPropertyValue('--bsc-accent').trim() ||
      '#b48cff'
    const font = getComputedStyle(document.body).fontFamily || 'sans-serif'
    const bg = ctx.createLinearGradient(0, 0, 1080, 1350)
    bg.addColorStop(0, '#120c1e')
    bg.addColorStop(1, '#04030a')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, 1080, 1350)
    const glow = ctx.createRadialGradient(200, 160, 0, 200, 160, 900)
    glow.addColorStop(0, `${accent}66`)
    glow.addColorStop(1, `${accent}00`)
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, 1080, 1350)
    ctx.fillStyle = accent
    ctx.font = `800 40px ${font}`
    ctx.fillText(
      span === 'month'
        ? 'MY MONTH IN MUSIC'
        : span === 'year'
          ? 'MY YEAR IN MUSIC'
          : 'MY MUSIC',
      90,
      150
    )
    ctx.fillStyle = '#fff'
    ctx.font = `800 120px ${font}`
    ctx.fillText(durationWords(stats.seconds), 90, 300)
    ctx.fillStyle = 'rgb(255 255 255 / 70%)'
    ctx.font = `500 40px ${font}`
    ctx.fillText(
      `${stats.plays} plays · ${stats.artists} artists · ${stats.tracks} tracks`,
      90,
      370
    )
    const list = (
      title: string,
      items: { label: string; count: number }[],
      y: number
    ): void => {
      ctx.fillStyle = accent
      ctx.font = `700 34px ${font}`
      ctx.fillText(title, 90, y)
      items.slice(0, 5).forEach((item, i) => {
        ctx.fillStyle = '#fff'
        ctx.font = `700 44px ${font}`
        const label = item.label.length > 32 ? `${item.label.slice(0, 31)}…` : item.label
        ctx.fillText(`${i + 1}. ${label}`, 90, y + 70 + i * 64)
        ctx.fillStyle = 'rgb(255 255 255 / 55%)'
        ctx.font = `500 32px ${font}`
        const plays = `${item.count}`
        ctx.fillText(plays, 990 - ctx.measureText(plays).width, y + 70 + i * 64)
      })
    }
    list('TOP ARTISTS', stats.topArtists, 500)
    list('TOP TRACKS', stats.topTracks, 900)
    ctx.fillStyle = accent
    ctx.font = `800 30px ${font}`
    ctx.fillText('#1 Skids ReSound', 90, 1290)
    const png = canvas.toDataURL('image/png')
    await window.bsc.shareImage(png, 'save', 'my-resound-wrapped')
  }
</script>

<div class="listening" data-bsc-listening>
  <nav class="tabs" aria-label="Your listening">
    {#each TABS as [id, label] (id)}
      <button class:on={tab === id} aria-pressed={tab === id} onclick={() => (tab = id)}
        >{label}</button
      >
    {/each}
  </nav>

  {#if !view}
    <p class="empty">Loading…</p>
  {:else if tab === 'wrapped'}
    <div class="spans" role="radiogroup" aria-label="Over">
      {#each [['month', 'Last 30 days'], ['year', 'This year'], ['stats', 'All time']] as [id, label] (id)}
        <button
          role="radio"
          aria-checked={span === id}
          class:on={span === id}
          onclick={() => (span = id as typeof span)}>{label}</button
        >
      {/each}
      <button class="share" onclick={() => void shareWrapped()} disabled={!stats?.plays}
        >Save as a picture…</button
      >
    </div>
    {#if !stats || stats.plays === 0}
      <div class="hero empty-hero">
        <p class="big">Nothing yet</p>
        <p>
          Play something on SoundCloud: every track you hear for more than a few seconds lands
          here.
        </p>
      </div>
    {:else}
      <div
        class="hero"
        style:--cover={topArtist?.artwork ? `url("${topArtist.artwork}")` : 'none'}
      >
        <p class="over">You listened for</p>
        <p class="big">{durationWords(stats.seconds)}</p>
        <p class="sub">
          {[
            `${stats.plays} plays`,
            `${stats.artists} artists`,
            `${stats.tracks} tracks`,
            peakHour ? `most often around ${peakHour}` : ''
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </div>

      <div class="grid">
        <section>
          <h3>Top artists</h3>
          <ol class="tops">
            {#each stats.topArtists.slice(0, 5) as a, i (a.key)}
              <li>
                <span class="n">{i + 1}</span>
                {#if a.artwork}<img src={a.artwork} alt="" />{:else}<span class="ph"
                  ></span>{/if}
                <span class="label">{a.label}</span>
                <span class="count">{a.count}</span>
              </li>
            {/each}
          </ol>
        </section>
        <section>
          <h3>Top tracks</h3>
          <ol class="tops">
            {#each stats.topTracks.slice(0, 5) as t, i (t.key)}
              <li>
                <span class="n">{i + 1}</span>
                {#if t.artwork}<img src={t.artwork} alt="" />{:else}<span class="ph"
                  ></span>{/if}
                <button class="label link" onclick={() => window.bsc.openPage(t.key)}
                  >{t.label}</button
                >
                <span class="count">{t.count}</span>
              </li>
            {/each}
          </ol>
        </section>
      </div>

      <div class="grid">
        <section>
          <h3>The last seven days</h3>
          <div class="week">
            {#each stats.week as d (d.day)}
              <div class="day" title={durationWords(d.seconds)}>
                <span class="bar" style:height={`${Math.max(3, (d.seconds / weekMax) * 100)}%`}
                ></span>
                <span class="dname">{dayName(d.day)}</span>
              </div>
            {/each}
          </div>
        </section>
        <section>
          <h3>When you listen</h3>
          <div class="hours" aria-label="Plays by hour of the day">
            {#each stats.hours as count, hour (hour)}
              <span
                class="hour"
                title={`${hour}:00 — ${count} plays`}
                style:--a={count === 0 ? 0.06 : 0.18 + 0.82 * (count / hourMax)}
              ></span>
            {/each}
          </div>
          <div class="hour-labels">
            <span>Midnight</span><span>Noon</span><span>11 pm</span>
          </div>
        </section>
      </div>

      {#if stats.oftenSkipped.length > 0}
        <section>
          <h3>You often skip</h3>
          <ul class="chips">
            {#each stats.oftenSkipped.slice(0, 6) as s (s.key)}
              <li title={`Skipped ${s.count} times`}>{s.label} <b>×{s.count}</b></li>
            {/each}
          </ul>
        </section>
      {/if}
    {/if}
  {:else if tab === 'history'}
    <div class="row-head">
      <p class="hint">The last 200 tracks you heard. Stars and notes are yours alone.</p>
      {#if confirmClear}
        <span class="confirm"
          >Clear everything you’ve played?
          <button
            class="danger"
            onclick={() => {
              act({ kind: 'clear-history' })
              confirmClear = false
            }}>Clear</button
          >
          <button onclick={() => (confirmClear = false)}>Keep it</button></span
        >
      {:else}
        <button
          class="quiet"
          onclick={() => (confirmClear = true)}
          disabled={view.history.length === 0}>Clear history…</button
        >
      {/if}
    </div>
    {#if view.history.length === 0}
      <p class="empty">Nothing played yet.</p>
    {:else}
      <ul class="tracks">
        {#each view.history as play, i (`${play.url}${play.at}${i}`)}
          {@render trackRow(play, play)}
        {/each}
      </ul>
    {/if}
  {:else if tab === 'rated'}
    {#if rated.length === 0}
      <p class="empty">Give a track stars or a note in History and it’s kept here.</p>
    {:else}
      <ul class="tracks">
        {#each rated as track (track.url)}
          {@render trackRow(track, null)}
        {/each}
      </ul>
    {/if}
  {:else if tab === 'folders'}
    <form class="new-folder" onsubmit={createFolder}>
      <input
        bind:value={newFolder}
        placeholder="A new folder’s name"
        maxlength="60"
        aria-label="New folder name"
      />
      <button disabled={!newFolder.trim()}>Make folder</button>
    </form>
    <p class="hint">
      Your own folders of tracks, kept in ReSound. “Add what’s playing” puts the current track
      in.
    </p>
    <div class="folders">
      {#each view.folders as folder (folder.id)}
        {@const covers = folderMosaic(folder)}
        <article class="folder">
          <div class="mosaic" class:four={covers.length === 4}>
            {#each covers as cover (cover)}<img src={cover} alt="" />{:else}<span class="ph"
              ></span>{/each}
          </div>
          <div class="f-side">
            <h3>{folder.name}</h3>
            <p class="hint">
              {folder.tracks.length}
              {folder.tracks.length === 1 ? 'track' : 'tracks'}
            </p>
            <div class="f-actions">
              <button
                class="small"
                onclick={() => act({ kind: 'folder-add-current', id: folder.id })}
                >Add what’s playing</button
              >
              <button
                class="quiet small"
                onclick={() => act({ kind: 'folder-delete', id: folder.id })}>Delete</button
              >
            </div>
            <ul class="f-tracks">
              {#each folder.tracks.slice(0, 8) as t (t.url)}
                <li>
                  <button class="link" onclick={() => window.bsc.openPage(t.url)}
                    >{t.title}</button
                  >
                  <span class="artist">{t.artist}</span>
                  <button
                    class="x"
                    aria-label={`Take ${t.title} out`}
                    onclick={() => act({ kind: 'folder-remove', id: folder.id, url: t.url })}
                    >×</button
                  >
                </li>
              {/each}
            </ul>
          </div>
        </article>
      {:else}
        <p class="empty">No folders yet.</p>
      {/each}
    </div>
  {:else if tab === 'badges'}
    <p class="hint">{earnedCount} of {ACHIEVEMENTS.length} earned.</p>
    <div class="badges">
      {#each ACHIEVEMENTS as a (a.id)}
        {@const got = view.earned[a.id]}
        <div class="badge" class:got={got !== undefined}>
          <span class="medal"
            ><svg viewBox="0 0 24 24" aria-hidden="true"><path d={a.icon} /></svg></span
          >
          <span class="b-name">{a.name}</span>
          <span class="b-text">{a.description}</span>
          {#if got}<span class="b-when">{new Date(got).toLocaleDateString()}</span>{/if}
        </div>
      {/each}
    </div>
  {:else if tab === 'hidden'}
    <section>
      <h3>Pinned pages</h3>
      <p class="hint">
        Pinned pages sit in the sidebar. Pin the page you’re on from here or the command palette
        (Ctrl+K).
      </p>
      <button onclick={() => act({ kind: 'pin-current' })}>Pin the page I’m on</button>
      <ul class="plain">
        {#each view.pins as pin (pin.url)}
          <li>
            <button class="link" onclick={() => window.bsc.openPage(pin.url)}
              >{pin.title}</button
            >
            <button
              class="x"
              aria-label={`Unpin ${pin.title}`}
              onclick={() => act({ kind: 'pin-remove', url: pin.url })}>×</button
            >
          </li>
        {/each}
      </ul>
    </section>
    <section>
      <h3>Hidden artists</h3>
      <p class="hint">
        Their tracks are left out of SoundCloud’s lists and feeds while you browse.
      </p>
      <button onclick={() => act({ kind: 'hide-current-artist' })}
        >Hide the artist playing now</button
      >
      <ul class="plain">
        {#each view.hidden as artist (artist.slug)}
          <li>
            <span>{artist.name}</span>
            <button class="quiet" onclick={() => act({ kind: 'unhide', slug: artist.slug })}
              >Show again</button
            >
          </li>
        {:else}
          <li class="hint">Nobody hidden.</li>
        {/each}
      </ul>
    </section>
  {/if}
</div>

{#snippet trackRow(track: TrackRef, play: Play | null)}
  <li class="track">
    {#if track.artwork}<img src={track.artwork} alt="" />{:else}<span class="ph"></span>{/if}
    <div class="t-main">
      <button class="link t-title" onclick={() => window.bsc.openPage(track.url)}
        >{track.title}</button
      >
      <span class="artist"
        >{play ? `${track.artist} · ${when(play.at)}` : track.artist}{#if play?.skipped}<span
            class="skipped">&#32;· skipped</span
          >{/if}</span
      >
      {#if editing === track.url}
        <form
          class="note-edit"
          onsubmit={(e) => {
            e.preventDefault()
            saveNote()
          }}
        >
          <input
            bind:value={noteText}
            maxlength="500"
            placeholder="A note about this track"
            aria-label="Note"
          />
          <button>Save</button>
          <button type="button" class="quiet" onclick={() => (editing = '')}>Cancel</button>
        </form>
      {:else if view?.notes[track.url]}
        <button class="note" onclick={() => startNote(track.url)}
          >“{view.notes[track.url]}”</button
        >
      {/if}
    </div>
    <div class="stars" role="group" aria-label={`Your stars for ${track.title}`}>
      {#each [1, 2, 3, 4, 5] as n (n)}
        <button
          class="star"
          class:lit={(view?.ratings[track.url] ?? 0) >= n}
          aria-label={`${n} star${n === 1 ? '' : 's'}`}
          onclick={() => rate(track.url, n)}
          ><svg viewBox="0 0 24 24" aria-hidden="true"
            ><path
              d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z"
            /></svg
          ></button
        >
      {/each}
    </div>
    {#if editing !== track.url && !view?.notes[track.url]}
      <button class="quiet small" onclick={() => startNote(track.url)}>Note</button>
    {/if}
  </li>
{/snippet}

<style>
  .listening {
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding-bottom: 32px;
  }
  .tabs,
  .spans {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .tabs button,
  .spans button {
    padding: 6px 14px;
    border-radius: 999px;
    border: 1px solid var(--bsc-border);
    background: transparent;
    color: var(--bsc-text-secondary);
    font: inherit;
    font-size: 13px;
  }
  .tabs button.on,
  .spans button.on {
    background: color-mix(in srgb, var(--bsc-accent) 20%, transparent);
    border-color: var(--bsc-accent);
    color: var(--bsc-text-primary);
  }
  .spans .share {
    margin-left: auto;
  }
  button {
    font: inherit;
    font-size: 13px;
    color: var(--bsc-text-primary);
    background: var(--bsc-bg-hover);
    border: 1px solid var(--bsc-border);
    border-radius: 999px;
    padding: 5px 12px;
    cursor: default;
  }
  button:disabled {
    opacity: 0.5;
  }
  button:focus-visible {
    outline: 2px solid var(--bsc-focus);
    outline-offset: 1px;
  }
  button.quiet {
    background: transparent;
  }
  button.danger {
    background: #b3261e;
    border-color: #b3261e;
    color: #fff;
  }
  button.link {
    padding: 0;
    border: 0;
    background: none;
    border-radius: 0;
    text-align: left;
  }
  button.link:hover {
    text-decoration: underline;
  }
  button.small {
    padding: 3px 10px;
    font-size: 12px;
  }
  .x {
    width: 24px;
    height: 24px;
    padding: 0;
    flex: none;
    background: transparent;
    border: 0;
    font-size: 16px;
    color: var(--bsc-text-secondary);
  }
  .hint,
  .empty {
    margin: 0;
    font-size: 13px;
    color: var(--bsc-text-secondary);
  }
  h3 {
    margin: 0 0 10px;
    font-size: 14px;
    font-weight: 700;
  }
  section {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
    min-width: 0;
  }
  .grid section {
    align-items: stretch;
  }

  .hero {
    position: relative;
    overflow: hidden;
    padding: 28px;
    border-radius: 22px;
    background: linear-gradient(
      120deg,
      color-mix(in srgb, var(--bsc-accent) 50%, #120c1e),
      #07060c 80%
    );
    isolation: isolate;
  }
  .hero::before {
    content: '';
    position: absolute;
    inset: -40px -40px -40px 45%;
    z-index: -1;
    background: var(--cover) center / cover;
    filter: blur(28px) saturate(1.3);
    opacity: 0.45;
    mask-image: linear-gradient(90deg, transparent, #000 60%);
  }
  .hero p {
    margin: 0;
    color: #fff;
  }
  .hero .over {
    font-size: 13px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    opacity: 0.75;
  }
  .hero .big {
    font-size: 40px;
    font-weight: 800;
    line-height: 1.15;
    margin: 4px 0 6px;
  }
  .hero .sub {
    font-size: 14px;
    opacity: 0.8;
  }
  .empty-hero p:not(.big) {
    font-size: 14px;
    opacity: 0.8;
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px;
  }
  .grid > section {
    padding: 16px;
    border-radius: 16px;
    background: var(--bsc-bg-hover);
    border: 1px solid var(--bsc-border);
  }
  .tops {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .tops li {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 13px;
    min-width: 0;
  }
  .tops .n {
    width: 16px;
    flex: none;
    font-weight: 800;
    color: var(--bsc-accent);
  }
  .tops img,
  .tops .ph,
  .track img,
  .track .ph {
    width: 36px;
    height: 36px;
    flex: none;
    border-radius: 8px;
    object-fit: cover;
    background: var(--bsc-border);
  }
  .label {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .count {
    flex: none;
    font-variant-numeric: tabular-nums;
    color: var(--bsc-text-secondary);
  }
  .week {
    display: flex;
    align-items: flex-end;
    gap: 8px;
    height: 120px;
  }
  .day {
    flex: 1;
    height: 100%;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    align-items: center;
    gap: 6px;
  }
  .bar {
    width: 100%;
    border-radius: 6px 6px 3px 3px;
    background: linear-gradient(
      180deg,
      var(--bsc-accent),
      color-mix(in srgb, var(--bsc-accent) 40%, transparent)
    );
  }
  .dname {
    font-size: 11px;
    color: var(--bsc-text-secondary);
  }
  .hours {
    display: grid;
    grid-template-columns: repeat(24, 1fr);
    gap: 3px;
  }
  .hour {
    height: 104px;
    border-radius: 4px;
    background: color-mix(in srgb, var(--bsc-accent) calc(var(--a) * 100%), transparent);
  }
  .hour-labels {
    display: flex;
    justify-content: space-between;
    font-size: 11px;
    color: var(--bsc-text-secondary);
  }
  .chips {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .chips li {
    padding: 4px 10px;
    border-radius: 999px;
    background: var(--bsc-bg-hover);
    font-size: 12px;
  }

  .row-head {
    display: flex;
    align-items: center;
    gap: 12px;
    justify-content: space-between;
  }
  .confirm {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
  }
  .tracks {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
  }
  .track {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 8px 6px;
    border-radius: 12px;
  }
  .track:hover {
    background: var(--bsc-bg-hover);
  }
  .t-main {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .t-title {
    font-size: 14px;
    font-weight: 600;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .artist {
    font-size: 12px;
    color: var(--bsc-text-secondary);
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .skipped {
    color: #e0806d;
  }
  .note {
    align-self: flex-start;
    max-width: 100%;
    padding: 2px 8px;
    border-radius: 8px;
    font-size: 12px;
    font-style: italic;
    background: color-mix(in srgb, var(--bsc-accent) 12%, transparent);
    border: 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .note-edit {
    display: flex;
    gap: 6px;
    margin-top: 4px;
  }
  input {
    flex: 1;
    min-width: 0;
    font: inherit;
    font-size: 13px;
    padding: 6px 10px;
    border-radius: 8px;
    border: 1px solid var(--bsc-border);
    background: var(--bsc-bg-primary);
    color: var(--bsc-text-primary);
  }
  input:focus {
    outline: 2px solid var(--bsc-focus);
    outline-offset: -1px;
  }
  .stars {
    display: flex;
    flex: none;
  }
  .star {
    width: 24px;
    height: 24px;
    padding: 0;
    border: 0;
    background: none;
    display: grid;
    place-items: center;
  }
  .star svg {
    width: 16px;
    height: 16px;
    fill: none;
    stroke: var(--bsc-text-secondary);
    stroke-width: 1.6;
    stroke-linejoin: round;
  }
  .star.lit svg {
    fill: var(--bsc-accent);
    stroke: var(--bsc-accent);
  }

  .new-folder {
    display: flex;
    gap: 8px;
    max-width: 480px;
  }
  .folders {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(340px, 1fr));
    gap: 14px;
  }
  .folder {
    display: flex;
    gap: 14px;
    padding: 14px;
    border-radius: 16px;
    background: var(--bsc-bg-hover);
    border: 1px solid var(--bsc-border);
    min-width: 0;
  }
  .mosaic {
    width: 96px;
    height: 96px;
    flex: none;
    border-radius: 12px;
    overflow: hidden;
    display: grid;
    background: var(--bsc-border);
  }
  .mosaic.four {
    grid-template-columns: 1fr 1fr;
  }
  .mosaic img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .f-side {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .f-side h3 {
    margin: 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .f-actions {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
  }
  .f-tracks,
  .plain {
    list-style: none;
    margin: 4px 0 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
    width: 100%;
  }
  .f-tracks li,
  .plain li {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    font-size: 13px;
  }
  .f-tracks .link {
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .f-tracks .artist {
    flex: 1;
  }
  .plain li > span:first-child,
  .plain .link {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .badges {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
    gap: 12px;
  }
  .badge {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 6px;
    padding: 18px 12px 14px;
    border-radius: 16px;
    border: 1px solid var(--bsc-border);
    background: var(--bsc-bg-hover);
    opacity: 0.55;
    filter: grayscale(1);
  }
  .badge.got {
    opacity: 1;
    filter: none;
    border-color: color-mix(in srgb, var(--bsc-accent) 60%, transparent);
    box-shadow: 0 0 24px color-mix(in srgb, var(--bsc-accent) 18%, transparent);
  }
  .medal {
    width: 48px;
    height: 48px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    background: radial-gradient(
      circle at 35% 30%,
      color-mix(in srgb, var(--bsc-accent) 70%, #fff),
      var(--bsc-accent)
    );
  }
  .medal svg {
    width: 24px;
    height: 24px;
    fill: none;
    stroke: #120c1e;
    stroke-width: 1.8;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .b-name {
    font-size: 14px;
    font-weight: 700;
  }
  .b-text {
    font-size: 12px;
    color: var(--bsc-text-secondary);
  }
  .b-when {
    font-size: 11px;
    color: var(--bsc-accent);
  }
</style>
