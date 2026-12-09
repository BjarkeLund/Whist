<script lang="ts">
  import { liveQuery } from 'dexie'
  import { db, type Player } from '../lib/data/db'
  import {
    PLAYER_COLORS,
    addPlayer,
    deletePlayer,
    listPlayers,
    playerHasGames,
    renamePlayer,
    setPlayerArchived,
    setPlayerColor,
  } from '../lib/data/players'

  const players = liveQuery(() => listPlayers(db, true))

  let newName = $state('')
  let addError = $state('')
  let showArchived = $state(false)

  let editingId: string | null = $state(null)
  let editName = $state('')
  let editError = $state('')
  let editHasGames = $state(true)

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

  async function startEdit(p: Player) {
    if (editingId === p.id) {
      editingId = null
      return
    }
    editingId = p.id
    editName = p.name
    editError = ''
    editHasGames = await playerHasGames(p.id)
  }

  async function saveName(e: SubmitEvent, p: Player) {
    e.preventDefault()
    editError = ''
    try {
      await renamePlayer(p.id, editName)
      editingId = null
    } catch (err) {
      editError = (err as Error).message
    }
  }

  async function toggleArchived(p: Player) {
    await setPlayerArchived(p.id, !p.archived)
    editingId = null
  }

  async function remove(p: Player) {
    if (!confirm(`Slet ${p.name}? Det kan ikke fortrydes.`)) return
    try {
      await deletePlayer(p.id)
      editingId = null
    } catch (err) {
      editError = (err as Error).message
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
  <li class="card">
    <button class="row" onclick={() => startEdit(p)} aria-expanded={editingId === p.id}>
      <span class="dot" style:background={p.color}></span>
      <span class="name">{p.name}</span>
      <span class="chev muted">{editingId === p.id ? '▴' : '▾'}</span>
    </button>

    {#if editingId === p.id}
      <div class="edit">
        <form class="rename" onsubmit={(e) => saveName(e, p)}>
          <input class="field" bind:value={editName} aria-label="Navn" autocomplete="off" />
          <button class="btn" type="submit" disabled={!editName.trim() || editName.trim() === p.name}>Gem</button>
        </form>

        <div class="colors" role="radiogroup" aria-label="Farve">
          {#each PLAYER_COLORS as c}
            <button
              class="swatch"
              class:selected={p.color === c}
              style:background={c}
              role="radio"
              aria-checked={p.color === c}
              aria-label="Farve {c}"
              onclick={() => setPlayerColor(p.id, c)}
            ></button>
          {/each}
        </div>

        <div class="buttons">
          <button class="btn" onclick={() => toggleArchived(p)}>{p.archived ? 'Gendan' : 'Arkivér'}</button>
          {#if !editHasGames}
            <button class="btn btn-danger" onclick={() => remove(p)}>Slet</button>
          {/if}
        </div>
        {#if editHasGames && !p.archived}
          <p class="muted small">Spillere med gemte spil kan arkiveres, men ikke slettes.</p>
        {/if}
        {#if editError}<p class="error">{editError}</p>{/if}
      </div>
    {/if}
  </li>
{/snippet}

{#if $players && active.length === 0}
  <p class="muted">Ingen spillere endnu. Tilføj dem, du plejer at spille med.</p>
{/if}

<ul>
  {#each active as p (p.id)}
    {@render row(p)}
  {/each}
</ul>

{#if archived.length > 0}
  <button class="link muted" onclick={() => (showArchived = !showArchived)}>
    {showArchived ? 'Skjul' : 'Vis'} arkiverede ({archived.length})
  </button>
  {#if showArchived}
    <ul>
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
    display: grid;
    gap: 8px;
  }
  .row {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 14px;
    background: none;
    border: 0;
    text-align: left;
    cursor: pointer;
  }
  .name {
    flex: 1;
    font-weight: 500;
  }
  .edit {
    padding: 0 14px 14px;
    display: grid;
    gap: 12px;
  }
  .rename {
    display: flex;
    gap: 8px;
  }
  .colors {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
  .swatch {
    width: 28px;
    height: 28px;
    border-radius: 50%;
    border: 2px solid transparent;
    cursor: pointer;
    padding: 0;
  }
  .swatch.selected {
    outline: 2px solid var(--text);
    outline-offset: 2px;
  }
  .buttons {
    display: flex;
    gap: 8px;
  }
  .small {
    font-size: 0.85rem;
    margin: 0;
  }
  .link {
    background: none;
    border: 0;
    padding: 8px 0;
    cursor: pointer;
  }
</style>
