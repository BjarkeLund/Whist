<script lang="ts">
  import { liveQuery } from 'dexie'
  import { db } from '../lib/data/db'
  import {
    PLAYER_COLORS,
    colorFor,
    deletePlayer,
    playerHasGames,
    renamePlayer,
    setPlayerArchived,
    setPlayerColor,
  } from '../lib/data/players'
  import { loadFinishedGames } from '../lib/data/sessions'
  import { callLabel } from '../lib/game/calls'
  import { CALL_GROUP_LABEL, cumulativeTotals, percent, playerStats } from '../lib/game/stats'
  import { formatDate, formatPoints } from '../lib/game/summary'
  import GameChart from '../lib/GameChart.svelte'
  import { go, replace } from '../lib/router.svelte'
  import { theme } from '../lib/theme.svelte'

  let { id }: { id: string } = $props()

  const data = $derived(
    liveQuery(async () => {
      const [player, games] = await Promise.all([db.players.get(id), loadFinishedGames(db)])
      return { player: player ?? null, games }
    }),
  )

  let player = $derived($data?.player)
  let stats = $derived($data ? playerStats($data.games, id) : null)
  let color = $derived(colorFor(player?.color ?? '#888', theme.dark))

  // All-time total after each of this player's games.
  let chart = $derived.by(() => {
    if (!$data || !stats || stats.games < 2) return null
    const { games, totals } = cumulativeTotals($data.games)
    const mine = games.map((g, i) => ({ g, total: totals[i + 1][id] })).filter((x) => x.g.seating.includes(id))
    return {
      labels: ['Start', ...mine.map((x) => formatDate(x.g.date, false))],
      series: [{ name: player?.name ?? '', color, values: [0, ...mine.map((x) => x.total)] }],
    }
  })

  let recent = $derived(stats ? [...stats.results].reverse().slice(0, 10) : [])

  // Editing
  let editing = $state(false)
  let editName = $state('')
  let editError = $state('')

  function startEdit() {
    editing = !editing
    editName = player?.name ?? ''
    editError = ''
  }

  async function saveName(e: SubmitEvent) {
    e.preventDefault()
    editError = ''
    try {
      await renamePlayer(id, editName)
    } catch (err) {
      editError = (err as Error).message
    }
  }

  async function remove() {
    if (!player || !confirm(`Slet ${player.name}? Det kan ikke fortrydes.`)) return
    try {
      await deletePlayer(id)
      replace('spillere')
    } catch (err) {
      editError = (err as Error).message
    }
  }

  let hasGames = $state(true)
  $effect(() => {
    void $data
    playerHasGames(id).then((v) => (hasGames = v))
  })
</script>

<button class="back" onclick={() => go('spillere')}>‹ Spillere</button>

{#if player === null}
  <p class="muted">Spilleren findes ikke.</p>
{:else if player && stats}
  <div class="title">
    <span class="dot big" style:background={color}></span>
    <h1>{player.name}</h1>
    {#if player.archived}<span class="tag muted">arkiveret</span>{/if}
    <button class="btn edit-btn" onclick={startEdit} aria-expanded={editing}>{editing ? 'Luk' : 'Rediger'}</button>
  </div>

  {#if editing}
    <div class="card edit">
      <form class="rename" onsubmit={saveName}>
        <input class="field" bind:value={editName} aria-label="Navn" autocomplete="off" />
        <button class="btn" type="submit" disabled={!editName.trim() || editName.trim() === player.name}>Gem</button>
      </form>
      <div class="colors" role="radiogroup" aria-label="Farve">
        {#each PLAYER_COLORS as c}
          <button
            class="swatch"
            class:selected={player.color === c}
            style:background={colorFor(c, theme.dark)}
            role="radio"
            aria-checked={player.color === c}
            aria-label="Farve {c}"
            onclick={() => setPlayerColor(id, c)}
          ></button>
        {/each}
      </div>
      <div class="buttons">
        <button class="btn" onclick={() => setPlayerArchived(id, !player!.archived)}
          >{player.archived ? 'Gendan' : 'Arkivér'}</button
        >
        {#if !hasGames}<button class="btn btn-danger" onclick={remove}>Slet</button>{/if}
      </div>
      {#if hasGames}<p class="muted small">Spillere med gemte spil kan arkiveres, men ikke slettes.</p>{/if}
      {#if editError}<p class="error">{editError}</p>{/if}
    </div>
  {/if}

  {#if stats.games === 0}
    <p class="muted">Ingen afsluttede spil endnu.</p>
  {:else}
    <section class="tiles">
      <div class="card tile wide">
        <span class="label">Point i alt</span>
        <strong class="hero" class:pos={stats.total > 0} class:neg={stats.total < 0}>{formatPoints(stats.total)}</strong>
        <span class="sub muted">{formatPoints(stats.average)} i snit pr. spil</span>
      </div>
      <div class="card tile">
        <span class="label">Sejre</span>
        <strong>{stats.wins} <small class="muted">af {stats.games}</small></strong>
        <span class="sub muted">{percent(stats.wins, stats.games)}</span>
      </div>
      <div class="card tile">
        <span class="label">Gns. placering</span>
        <strong>{stats.averageRank.toLocaleString('da-DK', { maximumFractionDigits: 1 })}</strong>
        <span class="sub muted">1 = bedst</span>
      </div>
      {#if stats.best}
        <button class="card tile link-tile" onclick={() => go('historik', stats!.best!.gameId)}>
          <span class="label">Bedste spil</span>
          <strong>{formatPoints(stats.best.total)}</strong>
          <span class="sub muted">{formatDate(stats.best.date, false)}</span>
        </button>
      {/if}
      {#if stats.worst}
        <button class="card tile link-tile" onclick={() => go('historik', stats!.worst!.gameId)}>
          <span class="label">Værste spil</span>
          <strong>{formatPoints(stats.worst.total)}</strong>
          <span class="sub muted">{formatDate(stats.worst.date, false)}</span>
        </button>
      {/if}
      <div class="card tile">
        <span class="label">Sejre i træk</span>
        <strong>{stats.currentStreak}</strong>
        <span class="sub muted">Rekord: {stats.longestStreak}</span>
      </div>
      <div class="card tile">
        <span class="label">Runder spillet</span>
        <strong>{stats.roundsPlayed}</strong>
        <span class="sub muted">{percent(stats.roundsGained, stats.roundsPlayed)} med plus</span>
      </div>
    </section>

    {#if chart}
      <section>
        <h2>Udvikling</h2>
        <p class="muted small caption">Samlede point efter hvert spil</p>
        <GameChart
          labels={chart.labels}
          series={chart.series}
          tooltipTitle={(label, i) => (i === 0 ? 'Start' : `Efter spillet ${label}`)}
          ariaLabel="{player.name}s samlede point efter hvert spil. Se listen over spil nedenfor."
        />
      </section>
    {/if}

    {#if stats.calls}
      {@const c = stats.calls}
      <section>
        <h2>Meldinger</h2>
        <p class="muted small caption">Kun spil spillet i appen</p>
        <table class="card calls">
          <thead>
            <tr><th></th><th>Antal</th><th>Vundet</th><th></th></tr>
          </thead>
          <tbody>
            <tr class="strong">
              <td>Som melder</td>
              <td>{c.asCaller.made}</td>
              <td>{c.asCaller.won}</td>
              <td>{percent(c.asCaller.won, c.asCaller.made)}</td>
            </tr>
            {#each c.byGroup as g (g.group)}
              <tr class="sub-row">
                <td>{CALL_GROUP_LABEL[g.group]}</td>
                <td>{g.made}</td>
                <td>{g.won}</td>
                <td>{percent(g.won, g.made)}</td>
              </tr>
            {/each}
            {#if c.alone.made > 0}
              <tr class="sub-row">
                <td>Alene (selvmakker/sol)</td>
                <td>{c.alone.made}</td>
                <td>{c.alone.won}</td>
                <td>{percent(c.alone.won, c.alone.made)}</td>
              </tr>
            {/if}
            <tr class="strong">
              <td>Som makker</td>
              <td>{c.asPartner.made}</td>
              <td>{c.asPartner.won}</td>
              <td>{percent(c.asPartner.won, c.asPartner.made)}</td>
            </tr>
            <tr class="strong">
              <td>Mod melderen</td>
              <td>{c.asOpponent.rounds}</td>
              <td>{c.asOpponent.beatCall}</td>
              <td>{percent(c.asOpponent.beatCall, c.asOpponent.rounds)}</td>
            </tr>
          </tbody>
        </table>
        <p class="muted small">"Mod melderen – vundet" er runder, hvor melderen ikke klarede sin melding.</p>
        {#if c.biggestWin}
          <p class="small">
            Største vundne melding: <strong>{callLabel(c.biggestWin.call)}</strong> med {c.biggestWin.stik} stik,
            {formatPoints(c.biggestWin.points)}
          </p>
        {/if}
      </section>
    {:else}
      <p class="muted small">Statistik om meldinger kommer, når der er spillet spil i appen.</p>
    {/if}

    <section>
      <h2>Seneste spil</h2>
      <ul class="card games">
        {#each recent as r (r.gameId)}
          <li>
            <button onclick={() => go('historik', r.gameId)}>
              <span class="date">{formatDate(r.date)}</span>
              <span class="place muted">{r.won ? 'Vandt' : `${r.rank}. af ${r.players}`}</span>
              <span class="pts" class:pos={r.total > 0} class:neg={r.total < 0}>{formatPoints(r.total)}</span>
            </button>
          </li>
        {/each}
      </ul>
    </section>
  {/if}
{/if}

<style>
  .back {
    background: none;
    border: 0;
    color: var(--accent);
    font-weight: 600;
    padding: 0 0 10px;
    cursor: pointer;
  }
  .title {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 16px;
  }
  .title h1 {
    margin: 0;
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .dot.big {
    width: 14px;
    height: 14px;
  }
  .tag {
    font-size: 0.75rem;
  }
  .edit-btn {
    padding: 6px 12px;
  }
  .edit {
    padding: 14px;
    display: grid;
    gap: 12px;
    margin-bottom: 16px;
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
    border: 0;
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
  section {
    margin: 24px 0;
  }
  .caption {
    margin: -6px 0 10px;
  }
  .tiles {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  .tile {
    padding: 12px;
    display: grid;
    gap: 2px;
    text-align: left;
    font: inherit;
    color: inherit;
  }
  .tile.wide {
    grid-column: 1 / -1;
  }
  .link-tile {
    cursor: pointer;
  }
  .label {
    font-size: 0.8rem;
    color: var(--muted);
  }
  .tile strong {
    font-size: 1.35rem;
    font-variant-numeric: tabular-nums;
  }
  .tile strong small {
    font-size: 0.85rem;
    font-weight: 500;
  }
  .hero {
    font-size: 2rem !important;
  }
  .sub {
    font-size: 0.8rem;
  }
  .pos {
    color: var(--pos);
  }
  .neg {
    color: var(--neg);
  }
  .small {
    font-size: 0.85rem;
  }
  .calls {
    width: 100%;
    border-collapse: collapse;
    font-variant-numeric: tabular-nums;
    font-size: 0.9rem;
    padding: 0;
  }
  .calls th {
    font-size: 0.75rem;
    font-weight: 500;
    color: var(--muted);
    text-align: right;
    padding: 8px 12px 4px;
  }
  .calls td {
    padding: 7px 12px;
    text-align: right;
    border-top: 1px solid var(--border);
  }
  .calls td:first-child {
    text-align: left;
  }
  .calls tr.strong td {
    font-weight: 600;
  }
  .calls tr.sub-row td {
    border-top: 0;
    padding-top: 2px;
    color: var(--muted);
  }
  .calls tr.sub-row td:first-child {
    padding-left: 24px;
  }
  .games {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .games li + li {
    border-top: 1px solid var(--border);
  }
  .games button {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 12px 14px;
    background: none;
    border: 0;
    font: inherit;
    color: inherit;
    text-align: left;
    cursor: pointer;
  }
  .date {
    flex: 1;
  }
  .date::first-letter {
    text-transform: uppercase;
  }
  .place {
    font-size: 0.85rem;
  }
  .pts {
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    min-width: 4em;
    text-align: right;
  }
</style>
