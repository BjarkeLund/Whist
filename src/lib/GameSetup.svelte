<script lang="ts">
  // Shared game setup: date, host, which players, and their seats around the table.
  import { liveQuery } from 'dexie'
  import { db } from './data/db'
  import { addPlayer, listPlayers } from './data/players'
  import { MIN_PLAYERS } from './game/rotation'
  import SeatingTable from './SeatingTable.svelte'

  export const MAX_PLAYERS = 8

  let {
    date = $bindable(),
    hostId = $bindable(),
    seating = $bindable(),
    dealer = $bindable(),
  }: { date: string; hostId: string | null; seating: string[]; dealer: string | null } = $props()

  const allPlayers = liveQuery(() => listPlayers(db, true))
  let players = $derived($allPlayers ?? [])
  /** Players offered for selection: not archived, plus anyone already in this game. */
  let choosable = $derived(players.filter((p) => !p.archived || seating.includes(p.id)))

  let newName = $state('')
  let error = $state('')

  // Keep the dealer valid when players change.
  $effect(() => {
    if (!dealer || !seating.includes(dealer)) dealer = seating[0] ?? null
  })

  function toggle(id: string) {
    error = ''
    if (seating.includes(id)) seating = seating.filter((p) => p !== id)
    else if (seating.length < MAX_PLAYERS) seating = [...seating, id]
    else error = `Højst ${MAX_PLAYERS} spillere`
  }

  async function addNew(e: SubmitEvent) {
    e.preventDefault()
    error = ''
    try {
      const p = await addPlayer(newName)
      newName = ''
      if (seating.length < MAX_PLAYERS) seating = [...seating, p.id]
    } catch (err) {
      error = (err as Error).message
    }
  }
</script>

<div class="two">
  <label>
    <span class="label">Dato</span>
    <input class="field" type="date" bind:value={date} />
  </label>
  <label>
    <span class="label">Vært</span>
    <select class="field" bind:value={hostId}>
      <option value={null}>Ingen valgt</option>
      {#each choosable as p (p.id)}
        <option value={p.id}>{p.name}</option>
      {/each}
    </select>
  </label>
</div>

<section>
  <h2>Spillere <span class="muted count">{seating.length} valgt</span></h2>
  <div class="chips">
    {#each choosable as p (p.id)}
      <button
        type="button"
        class="chip"
        class:on={seating.includes(p.id)}
        aria-pressed={seating.includes(p.id)}
        onclick={() => toggle(p.id)}
      >
        <span class="dot" style:background={p.color}></span>{p.name}
      </button>
    {/each}
  </div>
  <form class="add" onsubmit={addNew}>
    <input class="field" placeholder="Ny spiller" bind:value={newName} autocomplete="off" />
    <button class="btn" type="submit" disabled={!newName.trim()}>Tilføj</button>
  </form>
  {#if error}<p class="error">{error}</p>{/if}
</section>

{#if seating.length > 0}
  <section>
    <h2>Bordet</h2>
    <SeatingTable {players} bind:seating bind:dealer chooseDealer={seating.length > MIN_PLAYERS} />
  </section>
{/if}

<style>
  section {
    margin: 24px 0;
  }
  .two {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }
  label {
    display: grid;
    gap: 4px;
  }
  .label {
    font-size: 0.85rem;
    color: var(--muted);
  }
  .count {
    font-weight: 400;
    font-size: 0.85rem;
    margin-left: 6px;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 12px;
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 8px 12px;
    border-radius: 999px;
    border: 1px solid var(--border);
    background: var(--surface);
    cursor: pointer;
  }
  .chip.on {
    border-color: var(--accent);
    background: color-mix(in srgb, var(--accent) 12%, var(--surface));
    font-weight: 600;
  }
  .add {
    display: flex;
    gap: 8px;
  }
</style>
