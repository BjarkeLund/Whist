<script lang="ts">
  import { liveQuery } from 'dexie'
  import { db } from '../lib/data/db'
  import { colorFor } from '../lib/data/players'
  import { getLiveSession, getRounds, loadFinishedGames } from '../lib/data/sessions'
  import { cumulativeTotals, overallStandings, records } from '../lib/game/stats'
  import { formatDate, formatPoints, summarize } from '../lib/game/summary'
  import GameChart from '../lib/GameChart.svelte'
  import { go } from '../lib/router.svelte'
  import { theme } from '../lib/theme.svelte'
  import { backup, backupAll, snoozeReminder } from '../lib/data/backup.svelte'
  import { gamesSinceBackup, needsReminder } from '../lib/data/backupRules'

  const data = liveQuery(async () => {
    const [games, players, live] = await Promise.all([loadFinishedGames(db), db.players.toArray(), getLiveSession(db)])
    const liveRounds = live ? (await getRounds(live.id, db)).length : 0
    return { games, players: new Map(players.map((p) => [p.id, p])), live: live ?? null, liveRounds }
  })

  // Opened in Safari instead of from the home screen? Its data is separate from the installed app's.
  const INSTALL_KEY = 'whist-install-hint-hidden'
  const inBrowser =
    !matchMedia('(display-mode: standalone)').matches &&
    (navigator as Navigator & { standalone?: boolean }).standalone !== true &&
    navigator.maxTouchPoints > 0
  let showInstall = $state(inBrowser && !localStorage.getItem(INSTALL_KEY))
  function hideInstall() {
    localStorage.setItem(INSTALL_KEY, '1')
    showInstall = false
  }

  let unsaved =$derived($data ? gamesSinceBackup($data.games, backup.lastAt) : 0)
  let remind = $derived(needsReminder(backup, unsaved, Date.now()))
  let backupError = $state('')

  async function takeBackup() {
    backupError = ''
    try {
      await backupAll()
    } catch (err) {
      backupError = `Backup fejlede: ${(err as Error).message}`
    }
  }

  const name = (pid: string) => $data?.players.get(pid)?.name ?? '?'
  const color = (pid: string) => colorFor($data?.players.get(pid)?.color ?? '#888', theme.dark)

  /** "Mini", "Mini og Frank", "Mini, Frank og Mille" */
  const andList = (names: string[]) =>
    names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} og ${names.at(-1)}`

  let played =$derived(($data?.games ?? []).filter((g) => g.rounds.length > 0))
  let standings = $derived(overallStandings(played))
  let recs = $derived(records(played))

  let latest = $derived.by(() => {
    const g = played.at(-1)
    if (!g) return null
    return { game: g, summary: summarize(g.seating, g.rounds.map((r) => r.deltas)) }
  })

  let chart = $derived.by(() => {
    if (played.length < 2) return null
    const { games, totals } = cumulativeTotals(played)
    return {
      labels: ['Start', ...games.map((g) => formatDate(g.date, false))],
      series: standings.map((s) => ({
        name: name(s.playerId),
        color: color(s.playerId),
        // Before a player's first game there is no line.
        values: totals.map((t, i) => (i === 0 ? 0 : (t[s.playerId] ?? null))),
      })),
    }
  })
</script>

<h1>Overblik</h1>

{#if showInstall}
  <div class="card reminder">
    <strong>Installér appen</strong>
    <p class="small">
      Tryk på Del <span aria-hidden="true">(firkanten med pilen)</span> og vælg <strong>Føj til hjemmeskærm</strong>. Brug
      altid appen fra hjemmeskærmen: spil gemt her i browseren ses ikke i appen.
    </p>
    <div class="reminder-buttons">
      <button class="btn" onclick={hideInstall}>Skjul</button>
    </div>
  </div>
{/if}

{#if $data}
  {#if $data.live}
    <button class="card live" onclick={() => go('spil')}>
      <span>
        <strong>Spil i gang</strong>
        <span class="muted small">
          {formatDate($data.live.date)} · {$data.liveRounds}
          {$data.liveRounds === 1 ? 'runde' : 'runder'}
        </span>
      </span>
      <span class="go">Fortsæt ›</span>
    </button>
  {/if}

  {#if remind}
    <div class="card reminder" role="status">
      <strong>Tag en backup</strong>
      <p class="small">
        {unsaved} spil er kun gemt på denne telefon{backup.lastAt ? '' : ', og der er ikke taget en backup endnu'}. Gem en
        kopi i Filer eller iCloud, så de ikke går tabt.
      </p>
      <div class="reminder-buttons">
        <button class="btn btn-primary" onclick={takeBackup}>Tag backup</button>
        <button class="btn" onclick={snoozeReminder}>Senere</button>
      </div>
      {#if backupError}<p class="error small">{backupError}</p>{/if}
    </div>
  {/if}

  <div class="actions">
    {#if !$data.live}<button class="btn btn-primary big" onclick={() => go('spil')}>Nyt spil</button>{/if}
    <button class="btn big" onclick={() => go('indtast')}>Indtast spil fra papir</button>
  </div>

  {#if played.length === 0}
    <p class="muted empty">
      Når I har spillet et spil, kommer den samlede stilling, udviklingen og rekorderne her.
    </p>
  {:else}
    <section>
      <h2>Samlet stilling</h2>
      <p class="muted small caption">
        {played.length} spil siden {formatDate(played[0].date, false)}
      </p>
      <ol class="card standings">
        {#each standings as s, i (s.playerId)}
          <li>
            <button onclick={() => go('spillere', s.playerId)}>
              <span class="rank muted">{i + 1}.</span>
              <span class="dot" style:background={color(s.playerId)}></span>
              <span class="name">{name(s.playerId)}</span>
              <span class="meta muted">{s.games} spil · {s.wins} {s.wins === 1 ? 'sejr' : 'sejre'}</span>
              <span class="total">{formatPoints(s.total)}</span>
            </button>
          </li>
        {/each}
      </ol>
    </section>

    {#if chart}
      <section>
        <h2>Udvikling</h2>
        <p class="muted small caption">Samlede point efter hvert spil</p>
        <GameChart
          labels={chart.labels}
          series={chart.series}
          tooltipTitle={(label, i) => (i === 0 ? 'Start' : `Efter spillet ${label}`)}
          ariaLabel="Hver spillers samlede point efter hvert spil. Tallene står i den samlede stilling ovenfor."
        />
        <div class="legend">
          {#each chart.series as s}
            <span><span class="dot" style:background={s.color}></span>{s.name}</span>
          {/each}
        </div>
      </section>
    {/if}

    {#if latest}
      {@const g = latest.game}
      <section>
        <h2>Seneste spil</h2>
        <button class="card latest" onclick={() => go('historik', g.id)}>
          <span class="latest-head">
            <span class="date">{formatDate(g.date)}</span>
            <span class="muted small">{g.rounds.length} runder</span>
          </span>
          {#each latest.summary.standings.slice(0, 3) as st (st.playerId)}
            <span class="line">
              <span class="rank muted">{st.rank}.</span>
              <span class="dot" style:background={color(st.playerId)}></span>
              <span class="name">{name(st.playerId)}</span>
              <span class="total">{formatPoints(st.total)}</span>
            </span>
          {/each}
          <span class="more">Se spillet ›</span>
        </button>
      </section>
    {/if}

    <section>
      <h2>Rekorder</h2>
      <div class="tiles">
        {#if recs.bestGame}
          {@const r = recs.bestGame}
          <button class="card tile" onclick={() => go('historik', r.gameId)}>
            <span class="label">Bedste spil</span>
            <strong>{formatPoints(r.points)}</strong>
            <span class="sub">{name(r.playerId)} · {formatDate(r.date, false)}</span>
          </button>
        {/if}
        {#if recs.worstGame}
          {@const r = recs.worstGame}
          <button class="card tile" onclick={() => go('historik', r.gameId)}>
            <span class="label">Værste spil</span>
            <strong>{formatPoints(r.points)}</strong>
            <span class="sub">{name(r.playerId)} · {formatDate(r.date, false)}</span>
          </button>
        {/if}
        {#if recs.bestRound}
          {@const r = recs.bestRound}
          <button class="card tile" onclick={() => go('historik', r.gameId)}>
            <span class="label">Største runde</span>
            <strong>{formatPoints(r.points)}</strong>
            <span class="sub">{name(r.playerId)} · {formatDate(r.date, false)}</span>
          </button>
        {/if}
        {#if recs.worstRound}
          {@const r = recs.worstRound}
          <button class="card tile" onclick={() => go('historik', r.gameId)}>
            <span class="label">Største tab</span>
            <strong>{formatPoints(r.points)}</strong>
            <span class="sub">{name(r.playerId)} · {formatDate(r.date, false)}</span>
          </button>
        {/if}
        {#if recs.mostWins}
          {@const r = recs.mostWins}
          <button class="card tile" onclick={() => go('spillere', r.playerIds[0])}>
            <span class="label">Flest sejre</span>
            <strong>{r.wins}</strong>
            <span class="sub">{andList(r.playerIds.map(name))}</span>
          </button>
        {/if}
      </div>
    </section>
  {/if}
{/if}

<style>
  h1 {
    margin-bottom: 16px;
  }
  .live {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 14px;
    margin-bottom: 10px;
    font: inherit;
    color: inherit;
    text-align: left;
    cursor: pointer;
    border-color: var(--accent);
  }
  .live > span:first-child {
    display: grid;
    gap: 2px;
  }
  .reminder {
    padding: 14px;
    margin-bottom: 10px;
    border-left: 3px solid var(--accent);
  }
  .reminder p {
    margin: 4px 0 10px;
    line-height: 1.45;
  }
  .reminder-buttons {
    display: flex;
    gap: 8px;
  }
  .go {
    color: var(--accent);
    font-weight: 600;
    white-space: nowrap;
  }
  .actions {
    display: grid;
    gap: 8px;
  }
  .big {
    padding: 14px;
    font-size: 1.02rem;
  }
  .empty {
    margin-top: 24px;
  }
  section {
    margin: 26px 0;
  }
  .caption {
    margin: -6px 0 10px;
  }
  .small {
    font-size: 0.85rem;
  }
  .standings {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .standings li + li {
    border-top: 1px solid var(--border);
  }
  .standings button {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 9px;
    padding: 12px 14px;
    background: none;
    border: 0;
    font: inherit;
    color: inherit;
    text-align: left;
    cursor: pointer;
  }
  .rank {
    width: 1.5em;
    font-size: 0.85rem;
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
    font-size: 0.78rem;
    white-space: nowrap;
  }
  .total {
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    min-width: 3.5em;
    text-align: right;
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 14px;
    margin-top: 10px;
    font-size: 0.82rem;
  }
  .legend > span {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .latest {
    width: 100%;
    display: grid;
    gap: 8px;
    padding: 14px;
    font: inherit;
    color: inherit;
    text-align: left;
    cursor: pointer;
  }
  .latest-head {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
  }
  .date {
    font-weight: 600;
  }
  .date::first-letter {
    text-transform: uppercase;
  }
  .line {
    display: flex;
    align-items: center;
    gap: 9px;
  }
  .more {
    color: var(--accent);
    font-weight: 600;
    font-size: 0.9rem;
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
    font: inherit;
    color: inherit;
    text-align: left;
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
  .sub {
    font-size: 0.8rem;
    color: var(--muted);
  }
</style>
