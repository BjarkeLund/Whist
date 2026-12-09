// Statistics across games: overall standings, records and per-player numbers.
// Pure functions over plain game data, so they are easy to test.

import { SOL_MAX_STIK, type Call, type TrumpCallType } from './calls'
import type { PlayerId } from './scoring'
import { summarize } from './summary'

export type StatsRound = {
  deltas: Record<PlayerId, number>
  sitterIds: PlayerId[]
  call?: { callerId: PlayerId; partnerId: PlayerId | null; call: Call; stik: number }
}

export type StatsGame = {
  id: string
  date: string
  createdAt: number
  seating: PlayerId[]
  rounds: StatsRound[]
}

/** One finished game, from one player's point of view. */
export type GameResult = {
  gameId: string
  date: string
  total: number
  rank: number
  players: number
  won: boolean
}

/** Oldest first. Same-day games keep the order they were created in. */
export function sortGames<T extends StatsGame>(games: T[]): T[] {
  return [...games].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
}

/** Final result for every player in every game with at least one round, oldest game first. */
export function gameResults(games: StatsGame[]): Map<PlayerId, GameResult[]> {
  const out = new Map<PlayerId, GameResult[]>()
  for (const g of sortGames(games)) {
    if (g.rounds.length === 0) continue
    const s = summarize(
      g.seating,
      g.rounds.map((r) => r.deltas),
    )
    for (const st of s.standings) {
      const list = out.get(st.playerId) ?? []
      list.push({
        gameId: g.id,
        date: g.date,
        total: st.total,
        rank: st.rank,
        players: g.seating.length,
        won: st.rank === 1,
      })
      out.set(st.playerId, list)
    }
  }
  return out
}

export type OverallRow = { playerId: PlayerId; games: number; wins: number; total: number; average: number }

/** All-time standings: total points over all games, highest first. */
export function overallStandings(games: StatsGame[]): OverallRow[] {
  const rows: OverallRow[] = []
  for (const [playerId, results] of gameResults(games)) {
    const total = results.reduce((sum, r) => sum + r.total, 0)
    rows.push({
      playerId,
      games: results.length,
      wins: results.filter((r) => r.won).length,
      total,
      average: Math.round(total / results.length),
    })
  }
  return rows.sort((a, b) => b.total - a.total || b.wins - a.wins)
}

/**
 * Each player's all-time total after each game (oldest first), for a chart.
 * Index 0 is the start (0 for everyone). A player who did not play a game keeps their total.
 */
export function cumulativeTotals(games: StatsGame[]): { games: StatsGame[]; totals: Record<PlayerId, number>[] } {
  const played = sortGames(games).filter((g) => g.rounds.length > 0)
  const running: Record<PlayerId, number> = {}
  const totals: Record<PlayerId, number>[] = [{}]
  for (const g of played) {
    for (const r of g.rounds) {
      for (const [pid, d] of Object.entries(r.deltas)) running[pid] = (running[pid] ?? 0) + d
    }
    for (const pid of g.seating) running[pid] ??= 0
    totals.push({ ...running })
  }
  return { games: played, totals }
}

export type GameRecord = { playerId: PlayerId; gameId: string; date: string; points: number }

export type Records = {
  bestGame: GameRecord | null
  worstGame: GameRecord | null
  bestRound: GameRecord | null
  worstRound: GameRecord | null
  /** Everyone sharing the most wins (highest total first). */
  mostWins: { playerIds: PlayerId[]; wins: number } | null
}

export function records(games: StatsGame[]): Records {
  let bestGame: GameRecord | null = null
  let worstGame: GameRecord | null = null
  let bestRound: GameRecord | null = null
  let worstRound: GameRecord | null = null

  for (const [playerId, results] of gameResults(games)) {
    for (const r of results) {
      const rec = { playerId, gameId: r.gameId, date: r.date, points: r.total }
      if (!bestGame || r.total > bestGame.points) bestGame = rec
      if (!worstGame || r.total < worstGame.points) worstGame = rec
    }
  }
  for (const g of sortGames(games)) {
    for (const r of g.rounds) {
      for (const [playerId, points] of Object.entries(r.deltas)) {
        const rec = { playerId, gameId: g.id, date: g.date, points }
        if (points > 0 && (!bestRound || points > bestRound.points)) bestRound = rec
        if (points < 0 && (!worstRound || points < worstRound.points)) worstRound = rec
      }
    }
  }

  const standings = overallStandings(games)
  const maxWins = Math.max(0, ...standings.map((s) => s.wins))
  const mostWins =
    maxWins > 0 ? { playerIds: standings.filter((s) => s.wins === maxWins).map((s) => s.playerId), wins: maxWins } : null

  return { bestGame, worstGame, bestRound, worstRound, mostWins }
}

/** Did the caller's side make the call? */
export function callWon(call: Call, stik: number): boolean {
  return call.kind === 'sol' ? stik <= SOL_MAX_STIK[call.type] : stik >= call.level
}

export type CallGroup = 'almindelige' | 'halve' | 'gode' | 'vip' | 'sol'
export const CALL_GROUP_LABEL: Record<CallGroup, string> = {
  almindelige: 'Almindelige',
  halve: 'Halve',
  gode: 'Gode',
  vip: 'Vip',
  sol: 'Sol (alle slags)',
}
const CALL_GROUPS: CallGroup[] = ['almindelige', 'halve', 'gode', 'vip', 'sol']

export type CallTally = { made: number; won: number }

export type CallStats = {
  /** Rounds this player called. */
  asCaller: CallTally
  /** Of those, played alone (selvmakker or sol). */
  alone: CallTally
  byGroup: { group: CallGroup; made: number; won: number }[]
  /** Rounds where this player was chosen as partner. */
  asPartner: CallTally
  /** Rounds played against the caller. */
  asOpponent: { rounds: number; beatCall: number }
  /** Highest call this player made and won. */
  biggestWin: { call: Call; stik: number; points: number } | null
}

export type PlayerStats = {
  games: number
  wins: number
  total: number
  average: number
  averageRank: number
  best: GameResult | null
  worst: GameResult | null
  /** All games, oldest first. */
  results: GameResult[]
  /** Consecutive wins up to and including the latest game. */
  currentStreak: number
  longestStreak: number
  roundsPlayed: number
  roundsSatOut: number
  /** Rounds played with more than 0 points. */
  roundsGained: number
  biggestRoundGain: number
  biggestRoundLoss: number
  /** Null when the player has no rounds with a recorded call (games typed from paper). */
  calls: CallStats | null
}

export function playerStats(games: StatsGame[], playerId: PlayerId): PlayerStats {
  const results = gameResults(games).get(playerId) ?? []
  const total = results.reduce((s, r) => s + r.total, 0)

  let longestStreak = 0
  let run = 0
  for (const r of results) {
    run = r.won ? run + 1 : 0
    longestStreak = Math.max(longestStreak, run)
  }

  let best: GameResult | null = null
  let worst: GameResult | null = null
  for (const r of results) {
    if (!best || r.total > best.total) best = r
    if (!worst || r.total < worst.total) worst = r
  }

  let roundsPlayed = 0
  let roundsSatOut = 0
  let roundsGained = 0
  let biggestRoundGain = 0
  let biggestRoundLoss = 0

  const asCaller: CallTally = { made: 0, won: 0 }
  const alone: CallTally = { made: 0, won: 0 }
  const asPartner: CallTally = { made: 0, won: 0 }
  const asOpponent = { rounds: 0, beatCall: 0 }
  const groups = new Map<CallGroup, CallTally>()
  let biggestWin: CallStats['biggestWin'] = null
  let anyCalls = false

  for (const g of games) {
    if (!g.seating.includes(playerId)) continue
    for (const r of g.rounds) {
      if (r.sitterIds.includes(playerId)) {
        roundsSatOut++
        continue
      }
      roundsPlayed++
      const d = r.deltas[playerId] ?? 0
      if (d > 0) roundsGained++
      biggestRoundGain = Math.max(biggestRoundGain, d)
      biggestRoundLoss = Math.min(biggestRoundLoss, d)

      if (!r.call) continue
      anyCalls = true
      const won = callWon(r.call.call, r.call.stik)
      if (r.call.callerId === playerId) {
        tally(asCaller, won)
        if (!r.call.partnerId) tally(alone, won)
        const group: CallGroup = r.call.call.kind === 'sol' ? 'sol' : (r.call.call.type as TrumpCallType)
        const t = groups.get(group) ?? { made: 0, won: 0 }
        tally(t, won)
        groups.set(group, t)
        if (won && d > 0 && (!biggestWin || d > biggestWin.points)) {
          biggestWin = { call: r.call.call, stik: r.call.stik, points: d }
        }
      } else if (r.call.partnerId === playerId) {
        tally(asPartner, won)
      } else {
        asOpponent.rounds++
        if (!won) asOpponent.beatCall++
      }
    }
  }

  return {
    games: results.length,
    wins: results.filter((r) => r.won).length,
    total,
    average: results.length ? Math.round(total / results.length) : 0,
    averageRank: results.length ? results.reduce((s, r) => s + r.rank, 0) / results.length : 0,
    best,
    worst,
    results,
    currentStreak: run,
    longestStreak,
    roundsPlayed,
    roundsSatOut,
    roundsGained,
    biggestRoundGain,
    biggestRoundLoss,
    calls: anyCalls
      ? {
          asCaller,
          alone,
          byGroup: CALL_GROUPS.filter((g) => groups.has(g)).map((g) => ({ group: g, ...groups.get(g)! })),
          asPartner,
          asOpponent,
          biggestWin,
        }
      : null,
  }
}

function tally(t: CallTally, won: boolean) {
  t.made++
  if (won) t.won++
}

/** "67 %" (0 when nothing was tried). */
export function percent(part: number, whole: number): string {
  return `${whole ? Math.round((part / whole) * 100) : 0} %`
}
