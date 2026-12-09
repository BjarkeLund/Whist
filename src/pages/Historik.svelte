<script lang="ts">
  import { liveQuery } from 'dexie'
  import { db } from '../lib/data/db'
  import { listSessions } from '../lib/data/sessions'
  import { formatDate, formatPoints, summarize } from '../lib/game/summary'
  import { go } from '../lib/router.svelte'

  // Each game with its final result, newest first.
  const games = liveQuery(async () => {
    const [sessions, players, rounds] = await Promise.all([
      listSessions(db),
      db.players.toArray(),
      db.rounds.toArray(),
    ])
    const names = new Map(players.map((p) => [p.id, p]))
    const bySession = new Map<string, typeof rounds>()
    for (const r of rounds) {
      const list = bySession.get(r.sessionId) ?? []
      list.push(r)
      bySession.set(r.sessionId, list)
    }
    return sessions.map((s) => {
      const rs = (bySession.get(s.id) ?? []).sort((a, b) => a.index - b.index)
      const summary = summarize(
        s.seating,
        rs.map((r) => r.deltas),
      )
      return {
        session: s,
        rounds: rs.length,
        winners: summary.winners.map((id) => names.get(id)?.name ?? '?'),
        top: summary.standings[0]?.total ?? 0,
        players: s.seating.map((id) => names.get(id)),
        host: s.hostId ? names.get(s.hostId)?.name : undefined,
      }
    })
  })
</script>

<h1>Historik</h1>

{#if $games && $games.length === 0}
  <div class="empty card">
    <p>Ingen spil endnu.</p>
    <button class="btn btn-primary" onclick={() => go('indtast')}>Indtast et spil fra papir</button>
  </div>
{/if}

<ul>
  {#each $games ?? [] as g (g.session.id)}
    <li>
      <button class="card game" onclick={() => go('historik', g.session.id)}>
        <div class="top">
          <span class="date">{formatDate(g.session.date)}</span>
          {#if g.session.status === 'live'}<span class="badge live">I gang</span>{/if}
        </div>
        <div class="winner">
          {#if g.winners.length}
            {g.winners.length > 1 ? 'Delt sejr' : 'Vinder'}: <strong>{g.winners.join(' & ')}</strong>
            <span class="muted">{formatPoints(g.top)}</span>
          {:else}
            <span class="muted">Ingen runder endnu</span>
          {/if}
        </div>
        <div class="meta muted">
          <span class="dots">
            {#each g.players as p}<span class="dot" style:background={p?.color} title={p?.name}></span>{/each}
          </span>
          {g.rounds} runder{#if g.host} · hos {g.host}{/if}
        </div>
      </button>
    </li>
  {/each}
</ul>

<style>
  ul {
    list-style: none;
    padding: 0;
    margin: 0;
    display: grid;
    gap: 8px;
  }
  .game {
    width: 100%;
    text-align: left;
    padding: 14px;
    display: grid;
    gap: 4px;
    cursor: pointer;
  }
  .top {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .date {
    font-size: 0.85rem;
    color: var(--muted);
  }
  .date::first-letter {
    text-transform: uppercase;
  }
  .winner {
    font-size: 1.02rem;
  }
  .meta {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 0.85rem;
  }
  .dots {
    display: inline-flex;
    gap: 3px;
  }
  .dots .dot {
    width: 9px;
    height: 9px;
  }
  .badge {
    font-size: 0.7rem;
    font-weight: 700;
    padding: 2px 8px;
    border-radius: 999px;
  }
  .badge.live {
    background: var(--accent);
    color: var(--accent-text);
  }
  .empty {
    padding: 20px;
    text-align: center;
    display: grid;
    gap: 12px;
    justify-items: center;
  }
  .empty p {
    margin: 0;
  }
</style>
