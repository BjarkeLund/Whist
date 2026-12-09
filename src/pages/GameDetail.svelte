<script lang="ts">
  import { liveQuery } from 'dexie'
  import { db } from '../lib/data/db'
  import { colorFor } from '../lib/data/players'
  import { deleteSession, getRounds } from '../lib/data/sessions'
  import { exportData, exportFileName, shareOrDownload } from '../lib/data/transfer'
  import { callLabel } from '../lib/game/calls'
  import { formatDate, formatPoints, summarize } from '../lib/game/summary'
  import GameChart from '../lib/GameChart.svelte'
  import { go, replace } from '../lib/router.svelte'
  import { theme } from '../lib/theme.svelte'

  let { id }: { id: string } = $props()

  const data = $derived(
    liveQuery(async () => {
      const session = await db.sessions.get(id)
      if (!session) return null
      const [rounds, players] = await Promise.all([getRounds(id, db), db.players.toArray()])
      return { session, rounds, players: new Map(players.map((p) => [p.id, p])) }
    }),
  )

  let game = $derived($data)
  let summary = $derived(game ? summarize(game.session.seating, game.rounds.map((r) => r.deltas)) : null)
  const name = (pid: string) => game?.players.get(pid)?.name ?? '?'
  const color = (pid: string) => colorFor(game?.players.get(pid)?.color ?? '#888', theme.dark)

  let chartSeries = $derived(
    game && summary
      ? game.session.seating.map((pid) => ({
          name: name(pid),
          color: color(pid),
          values: [0, ...summary.totals.map((t) => t[pid])],
        }))
      : [],
  )
  let chartLabels = $derived(summary ? ['Start', ...summary.totals.map((_, i) => String(i + 1))] : [])

  let showDeltas = $state(false)
  let message = $state('')

  async function exportGame() {
    message = ''
    try {
      const outcome = await shareOrDownload(await exportData([id]), exportFileName('spil', new Date(game!.session.date)))
      if (outcome !== 'cancelled') message = 'Filen er klar.'
    } catch (err) {
      message = `Eksport fejlede: ${(err as Error).message}`
    }
  }

  async function remove() {
    if (!confirm('Slet dette spil? Det kan ikke fortrydes.')) return
    await deleteSession(id)
    replace('historik')
  }
</script>

<button class="back" onclick={() => go('historik')}>‹ Historik</button>

{#if game === null}
  <p class="muted">Spillet findes ikke.</p>
{:else if game && summary}
  {@const s = game.session}
  <h1 class="date">{formatDate(s.date)}</h1>
  <p class="meta muted">
    {summary.rounds} runder{#if s.hostId} · hos {name(s.hostId)}{/if} · {s.source === 'manual'
      ? 'indtastet fra papir'
      : s.status === 'live'
        ? 'i gang'
        : 'spillet i appen'}
  </p>

  <ol class="standings card">
    {#each summary.standings as st (st.playerId)}
      <li>
        <span class="rank muted">{st.rank}.</span>
        <span class="dot" style:background={color(st.playerId)}></span>
        <span class="name">{name(st.playerId)}</span>
        <span class="total">{formatPoints(st.total)}</span>
      </li>
    {/each}
  </ol>

  {#if summary.rounds > 0}
    <section>
      <h2>Stillingen gennem spillet</h2>
      <GameChart labels={chartLabels} series={chartSeries} />
    </section>

    <section class="highlights">
      {#if summary.biggestGain}
        <div class="card stat">
          <span class="muted small">Største runde</span>
          <strong>{formatPoints(summary.biggestGain.points)}</strong>
          <span class="small">{name(summary.biggestGain.playerId)}, runde {summary.biggestGain.round + 1}</span>
        </div>
      {/if}
      {#if summary.biggestLoss}
        <div class="card stat">
          <span class="muted small">Største tab</span>
          <strong>{formatPoints(summary.biggestLoss.points)}</strong>
          <span class="small">{name(summary.biggestLoss.playerId)}, runde {summary.biggestLoss.round + 1}</span>
        </div>
      {/if}
    </section>

    <section>
      <div class="table-head">
        <h2>Runder</h2>
        <div class="segmented small" role="radiogroup" aria-label="Vis">
          <button role="radio" aria-checked={!showDeltas} class:selected={!showDeltas} onclick={() => (showDeltas = false)}
            >Stilling</button
          >
          <button role="radio" aria-checked={showDeltas} class:selected={showDeltas} onclick={() => (showDeltas = true)}
            >Point pr. runde</button
          >
        </div>
      </div>
      <div class="table-scroll">
        <table class="rounds">
          <thead>
            <tr>
              <th>#</th>
              {#each s.seating as pid (pid)}<th><span class="dot" style:background={color(pid)}></span>{name(pid)}</th>{/each}
            </tr>
          </thead>
          <tbody>
            {#each game.rounds as r, i (r.id)}
              <tr>
                <td class="muted">{i + 1}</td>
                {#each s.seating as pid (pid)}
                  {@const sits = r.sitterIds.includes(pid)}
                  <td class:sits>
                    {#if showDeltas}
                      {sits ? '–' : formatPoints(r.deltas[pid] ?? 0)}
                    {:else}
                      {summary.totals[i][pid]}
                    {/if}
                  </td>
                {/each}
              </tr>
              {#if r.call}
                <tr class="call-row">
                  <td></td>
                  <td colspan={s.seating.length} class="muted">
                    {name(r.call.callerId)}: {callLabel(r.call.call)}{r.call.partnerId
                      ? ` med ${name(r.call.partnerId)}`
                      : r.call.call.kind === 'trump'
                        ? ' (selvmakker)'
                        : ''} · {r.call.stik} stik
                  </td>
                </tr>
              {/if}
            {/each}
          </tbody>
        </table>
      </div>
      <p class="muted small">Grå felter: sad over.</p>
    </section>
  {/if}

  <div class="actions">
    {#if s.source === 'manual'}
      <button class="btn" onclick={() => go('indtast', id)}>Rediger</button>
    {/if}
    <button class="btn" onclick={exportGame}>Eksportér</button>
    <button class="btn btn-danger" onclick={remove}>Slet</button>
  </div>
  {#if message}<p class="muted small">{message}</p>{/if}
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
  .date {
    margin-bottom: 4px;
  }
  .date::first-letter {
    text-transform: uppercase;
  }
  .meta {
    margin: 0 0 16px;
    font-size: 0.9rem;
  }
  section {
    margin: 24px 0;
  }
  .standings {
    list-style: none;
    margin: 0;
    padding: 4px 14px;
  }
  .standings li {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 0;
    border-bottom: 1px solid var(--border);
    font-variant-numeric: tabular-nums;
  }
  .standings li:last-child {
    border-bottom: 0;
  }
  .rank {
    width: 1.4em;
    font-size: 0.85rem;
  }
  .name {
    flex: 1;
    font-weight: 500;
  }
  .total {
    font-weight: 700;
  }
  .highlights {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  .stat {
    padding: 12px;
    display: grid;
    gap: 2px;
  }
  .stat strong {
    font-size: 1.4rem;
  }
  .small {
    font-size: 0.8rem;
  }
  .table-head {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 8px;
  }
  .segmented {
    display: inline-grid;
    grid-auto-flow: column;
    background: var(--surface-2);
    border-radius: 8px;
    padding: 2px;
  }
  .segmented button {
    border: 0;
    background: none;
    padding: 5px 9px;
    border-radius: 6px;
    color: var(--muted);
    cursor: pointer;
    font-size: 0.8rem;
  }
  .segmented button.selected {
    background: var(--surface);
    color: var(--text);
    font-weight: 600;
    box-shadow: 0 1px 2px rgb(0 0 0 / 0.12);
  }
  .table-scroll {
    overflow-x: auto;
    margin: 0 -16px;
    padding: 0 16px;
  }
  .rounds {
    width: 100%;
    border-collapse: collapse;
    font-variant-numeric: tabular-nums;
    font-size: 0.9rem;
  }
  .rounds th {
    font-size: 0.78rem;
    font-weight: 600;
    padding: 6px 4px;
    text-align: right;
    white-space: nowrap;
  }
  .rounds th:first-child,
  .rounds td:first-child {
    text-align: left;
    width: 22px;
  }
  .rounds th .dot {
    width: 8px;
    height: 8px;
    margin-right: 4px;
  }
  .rounds td {
    padding: 6px 4px;
    text-align: right;
    border-top: 1px solid var(--border);
  }
  .rounds td.sits {
    background: var(--surface-2);
    color: var(--muted);
  }
  .call-row td {
    border-top: 0;
    padding-top: 0;
    font-size: 0.75rem;
    text-align: left !important;
  }
  .actions {
    display: flex;
    gap: 8px;
    margin-top: 8px;
  }
</style>
