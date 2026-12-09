<script lang="ts">
  import { liveQuery } from 'dexie'
  import { db, type Player } from '../lib/data/db'
  import { addPlayer, colorFor, listPlayers } from '../lib/data/players'
  import { loadFinishedGames } from '../lib/data/sessions'
  import { overallStandings, type OverallRow } from '../lib/game/stats'
  import { formatPoints } from '../lib/game/summary'
  import { go } from '../lib/router.svelte'
  import { theme } from '../lib/theme.svelte'

  const players = liveQuery(() => listPlayers(db, true))
  const standings = liveQuery(async () => new Map(overallStandings(await loadFinishedGames(db)).map((r) => [r.playerId, r])))

  let newName = $state('')
  let addError = $state('')
  let showArchived = $state(false)

  let active = $derived(($players ?? []).filter((p) => !p.archived))
  let archived = $derived(($players ?? []).filter((p) => p.archived))

  async function add(e: SubmitEvent) {
    e.preventDefault()
    addError = ''
    try {
      await addPlayer(newName)
      newName = ''
    } catch (err) {
      addError = (err as Error).message
    }
  }
</script>

<h1>Spillere</h1>

<form class="add" onsubmit={add}>
  <input class="field" placeholder="Navn på ny spiller" bind:value={newName} autocomplete="off" />
  <button class="btn btn-primary" type="submit" disabled={!newName.trim()}>Tilføj</button>
</form>
{#if addError}<p class="error">{addError}</p>{/if}

{#snippet row(p: Player)}
  {@const s: OverallRow | undefined = $standings?.get(p.id)}
  <li>
    <button class="row" onclick={() => go('spillere', p.id)}>
      <span class="dot" style:background={colorFor(p.color, theme.dark)}></span>
      <span class="name">{p.name}</span>
      {#if s}
        <span class="meta muted">{s.games} spil · {s.wins} {s.wins === 1 ? 'sejr' : 'sejre'}</span>
        <span class="total">{formatPoints(s.total)}</span>
      {:else}
        <span class="meta muted">ingen spil</span>
      {/if}
      <span class="chev muted" aria-hidden="true">›</span>
    </button>
  </li>
{/snippet}

{#if $players && active.length === 0}
  <p class="muted">Ingen spillere endnu. Tilføj dem, du plejer at spille med.</p>
{/if}

{#if active.length > 0}
  <ul class="card">
    {#each active as p (p.id)}
      {@render row(p)}
    {/each}
  </ul>
  <p class="muted small">Tryk på en spiller for statistik, eller for at ændre navn og farve.</p>
{/if}

{#if archived.length > 0}
  <button class="link muted" onclick={() => (showArchived = !showArchived)}>
    {showArchived ? 'Skjul' : 'Vis'} arkiverede ({archived.length})
  </button>
  {#if showArchived}
    <ul class="card">
      {#each archived as p (p.id)}
        {@render row(p)}
      {/each}
    </ul>
  {/if}
{/if}

<style>
  .add {
    display: flex;
    gap: 8px;
    margin-bottom: 16px;
  }
  ul {
    list-style: none;
    padding: 0;
    margin: 0 0 12px;
  }
  li + li {
    border-top: 1px solid var(--border);
  }
  .row {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 14px;
    background: none;
    border: 0;
    font: inherit;
    color: inherit;
    text-align: left;
    cursor: pointer;
  }
  .name {
    flex: 1;
    font-weight: 500;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .meta {
    font-size: 0.8rem;
    white-space: nowrap;
  }
  .total {
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    min-width: 3.5em;
    text-align: right;
  }
  .chev {
    font-size: 1.2rem;
  }
  .small {
    font-size: 0.85rem;
  }
  .link {
    background: none;
    border: 0;
    padding: 8px 0;
    cursor: pointer;
  }
</style>
