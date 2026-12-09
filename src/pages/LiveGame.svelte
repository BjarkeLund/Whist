<script lang="ts">
  // A game in progress: scoreboard, who sits out, the next round, and the rounds so far.
  import { liveQuery } from 'dexie'
  import { db, type Round } from '../lib/data/db'
  import { colorFor } from '../lib/data/players'
  import { addRound, deleteSession, getRounds, removeLastRound, updateRound, updateSession } from '../lib/data/sessions'
  import { describeCall, roundLineup, upcomingDealer } from '../lib/game/live'
  import { sitOutCount } from '../lib/game/rotation'
  import { formatDate, formatPoints, summarize } from '../lib/game/summary'
  import GameChart from '../lib/GameChart.svelte'
  import RoundForm, { type RoundFormResult } from '../lib/RoundForm.svelte'
  import { go } from '../lib/router.svelte'
  import { theme } from '../lib/theme.svelte'
  import { keepScreenAwake } from '../lib/wakeLock'

  let { id }: { id: string } = $props()

  // The phone lies on the table between rounds: don't let the screen turn off.
  $effect(() => keepScreenAwake())

  const data = $derived(
    liveQuery(async () => {
      const session = await db.sessions.get(id)
      if (!session) return null
      const [rounds, players] = await Promise.all([getRounds(id, db), db.players.toArray()])
      return { session, rounds, players: new Map(players.map((p) => [p.id, p])) }
    }),
  )
  let game = $derived($data)

  const name = (pid: string) => game?.players.get(pid)?.name ?? '?'
  const color = (pid: string) => colorFor(game?.players.get(pid)?.color ?? '#888', theme.dark)

  let seating = $derived(game?.session.seating ?? [])
  let rounds = $derived(game?.rounds ?? [])
  let dealer = $derived(
    game
      ? upcomingDealer(seating, {
          firstDealerId: game.session.firstDealerId,
          dealerOverride: game.session.dealerOverride,
          lastSitters: rounds.at(-1)?.sitterIds,
        })
      : null,
  )
  let lineup = $derived(dealer ? roundLineup(seating, dealer) : { sitters: [], active: seating })
  let summary = $derived(summarize(seating, rounds.map((r) => r.deltas)))
  let lastDeltas = $derived(rounds.at(-1)?.deltas ?? null)
  let sitCount = $derived(sitOutCount(seating))

  let choosingSitter = $state(false)
  let editing: Round | null = $state(null)

  async function saveNew(r: RoundFormResult) {
    await addRound(id, { sitterIds: lineup.sitters, deltas: r.deltas, call: r.call, overridden: r.overridden })
    if (game?.session.dealerOverride) await updateSession(id, { dealerOverride: null })
  }

  async function saveEdit(r: RoundFormResult) {
    if (!editing) return
    await updateRound(editing.id, { call: r.call, deltas: r.deltas, overridden: r.overridden })
    editing = null
  }

  async function chooseDealer(pid: string) {
    choosingSitter = false
    const normal = upcomingDealer(seating, {
      firstDealerId: game?.session.firstDealerId,
      lastSitters: rounds.at(-1)?.sitterIds,
    })
    await updateSession(id, { dealerOverride: pid === normal ? null : pid })
  }

  async function undo() {
    const last = rounds.at(-1)
    if (!last) return
    if (!confirm(`Fortryd runde ${rounds.length}?`)) return
    await removeLastRound(id)
  }

  async function finish() {
    if (rounds.length === 0) {
      if (!confirm('Der er ikke spillet nogen runder. Slet spillet?')) return
      await deleteSession(id)
      return
    }
    if (!confirm('Afslut spillet? Det gemmes i historikken.')) return
    // Navigate first: this screen disappears as soon as the game is no longer in progress.
    const gameId = id
    go('historik', gameId)
    await updateSession(gameId, { status: 'finished', dealerOverride: null })
  }

  let chartSeries = $derived(
    seating.map((pid) => ({ name: name(pid), color: color(pid), values: [0, ...summary.totals.map((t) => t[pid])] })),
  )
  let chartLabels = $derived(['Start', ...summary.totals.map((_, i) => String(i + 1))])
</script>

{#if game === null}
  <p class="muted">Spillet findes ikke længere.</p>
{:else if game}
  <div class="title">
    <h1>Runde {rounds.length + 1}</h1>
    <span class="muted small">{formatDate(game.session.date, false)}</span>
  </div>

  <ol class="board card">
    {#each summary.standings as st (st.playerId)}
      {@const sits = lineup.sitters.includes(st.playerId)}
      <li class:sits>
        <span class="dot" style:background={color(st.playerId)}></span>
        <span class="name">{name(st.playerId)}</span>
        {#if sits}<span class="tag">sidder over</span>{/if}
        {#if lastDeltas && lastDeltas[st.playerId]}
          <span class="last muted">{formatPoints(lastDeltas[st.playerId])}</span>
        {/if}
        <span class="total">{formatPoints(st.total)}</span>
      </li>
    {/each}
  </ol>

  {#if sitCount > 0 && !editing}
    <div class="sitter">
      <span>
        {sitCount === 1 ? 'Sidder over' : 'Giver'}: <strong>{name(dealer!)}</strong>
        {#if sitCount > 1}<span class="muted">(+ {lineup.sitters.slice(1).map(name).join(', ')})</span>{/if}
      </span>
      <button class="link" onclick={() => (choosingSitter = !choosingSitter)}>{choosingSitter ? 'Luk' : 'Skift'}</button>
    </div>
    {#if choosingSitter}
      <div class="choose">
        {#each seating as pid (pid)}
          <button class="opt" class:on={pid === dealer} onclick={() => chooseDealer(pid)}>
            <span class="dot" style:background={color(pid)}></span>{name(pid)}
          </button>
        {/each}
        <p class="muted small">Rækkefølgen fortsætter fra den, du vælger.</p>
      </div>
    {/if}
  {/if}

  <section class="card round">
    {#if editing}
      {@const e = editing}
      <h2>Ret runde {e.index + 1}</h2>
      {#key e.id}
        <RoundForm
          players={game.players}
          {seating}
          sitters={e.sitterIds}
          initial={e.call ? { ...e.call, deltas: e.deltas, overridden: e.overridden } : null}
          saveLabel="Gem ændring"
          onsave={saveEdit}
          oncancel={() => (editing = null)}
        />
      {/key}
    {:else}
      {#key `${rounds.length}-${dealer}`}
        <RoundForm players={game.players} {seating} sitters={lineup.sitters} onsave={saveNew} />
      {/key}
    {/if}
  </section>

  {#if rounds.length > 0}
    <section>
      <h2>Stillingen</h2>
      <GameChart labels={chartLabels} series={chartSeries} />
    </section>

    <section>
      <h2>Runder</h2>
      <ol class="rounds">
        {#each [...rounds].reverse() as r (r.id)}
          <li class="card">
            <div class="r-head">
              <span class="muted small">Runde {r.index + 1}</span>
              <button class="link" onclick={() => (editing = r)}>Ret</button>
            </div>
            {#if r.call}<div class="desc">{describeCall(r.call, name)}{r.overridden ? ' · point rettet' : ''}</div>{/if}
            <div class="deltas small">
              {#each seating.filter((p) => !r.sitterIds.includes(p)) as p (p)}
                <span><span class="dot" style:background={color(p)}></span>{formatPoints(r.deltas[p] ?? 0)}</span>
              {/each}
            </div>
          </li>
        {/each}
      </ol>
    </section>
  {/if}

  <div class="footer">
    <button class="btn" disabled={rounds.length === 0} onclick={undo}>Fortryd sidste runde</button>
    <button class="btn btn-primary" onclick={finish}>Afslut spil</button>
  </div>
{/if}

<style>
  .title {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
  }
  .title h1 {
    margin-bottom: 12px;
  }
  .small {
    font-size: 0.8rem;
  }
  .board {
    list-style: none;
    margin: 0;
    padding: 2px 14px;
  }
  .board li {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 9px 0;
    border-bottom: 1px solid var(--border);
    font-variant-numeric: tabular-nums;
  }
  .board li:last-child {
    border-bottom: 0;
  }
  .board li.sits .name {
    color: var(--muted);
  }
  .name {
    flex: 1;
    font-weight: 500;
  }
  .tag {
    font-size: 0.7rem;
    color: var(--muted);
    background: var(--surface-2);
    border-radius: 999px;
    padding: 2px 8px;
  }
  .last {
    font-size: 0.8rem;
    min-width: 3.5em;
    text-align: right;
  }
  .total {
    font-weight: 700;
    min-width: 4em;
    text-align: right;
  }
  .sitter {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin: 12px 2px 0;
    font-size: 0.95rem;
  }
  .choose {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 8px;
  }
  .choose p {
    width: 100%;
    margin: 2px 0 0;
  }
  .opt {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 8px 12px;
    border-radius: 10px;
    border: 1px solid var(--border);
    background: var(--surface);
    cursor: pointer;
  }
  .opt.on {
    border-color: var(--accent);
    font-weight: 600;
  }
  .link {
    background: none;
    border: 0;
    color: var(--accent);
    font-weight: 600;
    cursor: pointer;
    padding: 4px 0;
  }
  section {
    margin: 20px 0;
  }
  .round {
    padding: 16px 14px;
  }
  .rounds {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 6px;
  }
  .rounds li {
    padding: 10px 12px;
  }
  .r-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .desc {
    font-weight: 500;
    margin: 2px 0 4px;
  }
  .deltas {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }
  .deltas .dot {
    width: 8px;
    height: 8px;
    margin-right: 4px;
  }
  .footer {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
    margin-top: 8px;
  }
</style>
