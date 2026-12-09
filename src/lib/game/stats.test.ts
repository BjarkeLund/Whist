import { describe, expect, it } from 'vitest'
import { callWon, cumulativeTotals, overallStandings, playerStats, records, type StatsGame } from './stats'

// Game 1: A + B win 8 almindelige with 9 stik (±20), then C loses 7 gode alone with 6 stik.
// Final: A 30, B 30, D −10, C −30.
const g1: StatsGame = {
  id: 'g1',
  date: '2026-01-01',
  createdAt: 2,
  seating: ['A', 'B', 'C', 'D'],
  rounds: [
    {
      deltas: { A: 20, B: 20, C: -20, D: -20 },
      sitterIds: [],
      call: { callerId: 'A', partnerId: 'B', call: { kind: 'trump', type: 'almindelige', level: 8 }, stik: 9 },
    },
    {
      deltas: { A: 10, B: 10, C: -10, D: 10 },
      sitterIds: [],
      call: { callerId: 'C', partnerId: null, call: { kind: 'trump', type: 'gode', level: 7 }, stik: 6 },
    },
  ],
}

// Game 2 (later date, created earlier): typed from paper, E sits out. Final: B 40, C/D/E 0, A −40.
const g2: StatsGame = {
  id: 'g2',
  date: '2026-02-01',
  createdAt: 1,
  seating: ['A', 'B', 'C', 'D', 'E'],
  rounds: [{ deltas: { A: -40, B: 40, C: 0, D: 0 }, sitterIds: ['E'] }],
}

// An empty game is ignored everywhere.
const g3: StatsGame = { id: 'g3', date: '2026-03-01', createdAt: 3, seating: ['A', 'B', 'C', 'D'], rounds: [] }

const games = [g2, g3, g1]

describe('overallStandings', () => {
  it('sums all games, highest first, more wins breaking ties', () => {
    expect(overallStandings(games)).toEqual([
      { playerId: 'B', games: 2, wins: 2, total: 70, average: 35 },
      { playerId: 'E', games: 1, wins: 0, total: 0, average: 0 },
      { playerId: 'A', games: 2, wins: 1, total: -10, average: -5 },
      { playerId: 'D', games: 2, wins: 0, total: -10, average: -5 },
      { playerId: 'C', games: 2, wins: 0, total: -30, average: -15 },
    ])
  })
})

describe('cumulativeTotals', () => {
  it('runs through the games by date and skips empty games', () => {
    const { games: played, totals } = cumulativeTotals(games)
    expect(played.map((g) => g.id)).toEqual(['g1', 'g2'])
    expect(totals).toHaveLength(3)
    expect(totals[1]).toEqual({ A: 30, B: 30, C: -30, D: -10 })
    expect(totals[2]).toEqual({ A: -10, B: 70, C: -30, D: -10, E: 0 })
  })
})

describe('records', () => {
  it('finds the best and worst game and round, and most wins', () => {
    const r = records(games)
    expect(r.bestGame).toEqual({ playerId: 'B', gameId: 'g2', date: '2026-02-01', points: 40 })
    expect(r.worstGame).toEqual({ playerId: 'A', gameId: 'g2', date: '2026-02-01', points: -40 })
    expect(r.bestRound?.points).toBe(40)
    expect(r.worstRound).toEqual({ playerId: 'A', gameId: 'g2', date: '2026-02-01', points: -40 })
    expect(r.mostWins).toEqual({ playerIds: ['B'], wins: 2 })
  })

  it('lists everyone tied for most wins', () => {
    expect(records([g1]).mostWins).toEqual({ playerIds: ['A', 'B'], wins: 1 })
  })

  it('is empty without games', () => {
    expect(records([])).toEqual({ bestGame: null, worstGame: null, bestRound: null, worstRound: null, mostWins: null })
  })
})

describe('playerStats', () => {
  it('counts games, streaks, rounds and calls for a caller', () => {
    const a = playerStats(games, 'A')
    expect(a.games).toBe(2)
    expect(a.wins).toBe(1) // shared first place counts as a win
    expect(a.total).toBe(-10)
    expect(a.results.map((r) => r.gameId)).toEqual(['g1', 'g2'])
    expect(a.currentStreak).toBe(0)
    expect(a.longestStreak).toBe(1)
    expect(a.averageRank).toBe(3) // 1st and 5th
    expect(a.best?.total).toBe(30)
    expect(a.worst?.total).toBe(-40)
    expect(a.roundsPlayed).toBe(3)
    expect(a.roundsGained).toBe(2)
    expect(a.biggestRoundGain).toBe(20)
    expect(a.biggestRoundLoss).toBe(-40)
    expect(a.calls).toEqual({
      asCaller: { made: 1, won: 1 },
      alone: { made: 0, won: 0 },
      byGroup: [{ group: 'almindelige', made: 1, won: 1 }],
      asPartner: { made: 0, won: 0 },
      asOpponent: { rounds: 1, beatCall: 1 },
      biggestWin: { call: { kind: 'trump', type: 'almindelige', level: 8 }, stik: 9, points: 20 },
    })
  })

  it('tracks partner rounds and lost selvmakker calls', () => {
    expect(playerStats(games, 'B').calls?.asPartner).toEqual({ made: 1, won: 1 })
    expect(playerStats(games, 'B').currentStreak).toBe(2)
    const c = playerStats(games, 'C').calls
    expect(c?.alone).toEqual({ made: 1, won: 0 })
    expect(c?.byGroup).toEqual([{ group: 'gode', made: 1, won: 0 }])
  })

  it('has no call stats for paper-only players and counts sit-outs', () => {
    const e = playerStats(games, 'E')
    expect(e.calls).toBeNull()
    expect(e.roundsSatOut).toBe(1)
    expect(e.roundsPlayed).toBe(0)
    expect(e.averageRank).toBe(2)
  })

  it('is all zeros for someone without games', () => {
    const x = playerStats(games, 'X')
    expect(x.games).toBe(0)
    expect(x.average).toBe(0)
    expect(x.best).toBeNull()
  })
})

describe('callWon', () => {
  it('handles trump and sol calls', () => {
    expect(callWon({ kind: 'trump', type: 'halve', level: 9 }, 9)).toBe(true)
    expect(callWon({ kind: 'trump', type: 'halve', level: 9 }, 8)).toBe(false)
    expect(callWon({ kind: 'sol', type: 'sol' }, 1)).toBe(true)
    expect(callWon({ kind: 'sol', type: 'ren' }, 1)).toBe(false)
  })
})
