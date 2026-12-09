import { describe, expect, it } from 'vitest'
import { formatPoints, parseScoreText, summarize } from './summary'

describe('summarize', () => {
  const seating = ['A', 'B', 'C', 'D', 'E']
  const deltas = [
    { A: 0, B: -20, C: 20, D: -20, E: 20 },
    { A: -80, B: 0, C: -80, D: 80, E: 80 },
  ]

  it('ranks players by final total, sharing ranks on ties', () => {
    const s = summarize(seating, deltas)
    expect(s.standings.map((x) => [x.playerId, x.total, x.rank])).toEqual([
      ['E', 100, 1],
      ['D', 60, 2],
      ['B', -20, 3],
      ['C', -60, 4],
      ['A', -80, 5],
    ])
    expect(s.winners).toEqual(['E'])
  })

  it('finds the biggest gain and loss', () => {
    const s = summarize(seating, deltas)
    expect(s.biggestGain).toEqual({ playerId: 'D', round: 1, points: 80 })
    expect(s.biggestLoss).toEqual({ playerId: 'A', round: 1, points: -80 })
  })

  it('reports a shared win', () => {
    expect(summarize(['A', 'B', 'C', 'D'], [{ A: 20, B: 20, C: -20, D: -20 }]).winners).toEqual(['A', 'B'])
  })

  it('handles a game with no rounds', () => {
    const s = summarize(seating, [])
    expect(s.winners).toEqual([])
    expect(s.standings.every((x) => x.total === 0)).toBe(true)
  })
})

describe('formatPoints', () => {
  it('signs numbers', () => {
    expect([formatPoints(120), formatPoints(-40), formatPoints(0)]).toEqual(['+120', '−40', '0'])
  })
})

describe('parseScoreText', () => {
  it('reads the paper format, ignoring "..." and odd spacing', () => {
    const r = parseScoreText(`Boa: 0, -80, -240...
      Jake: -20, -20, -180
      Mini:20,-60,-60
      Mille: -20, 60, 220…
      Frank: 20, 100, 260`)
    expect(r.names).toEqual(['Boa', 'Jake', 'Mini', 'Mille', 'Frank'])
    expect(r.totals[0]).toEqual([0, -80, -240])
    expect(r.totals[2]).toEqual([20, -60, -60])
    expect(r.totals[3]).toEqual([-20, 60, 220])
  })

  it('accepts the typographic minus sign', () => {
    expect(parseScoreText('A: −20').totals[0]).toEqual([-20])
  })

  it('rejects bad input', () => {
    expect(() => parseScoreText('')).toThrow('tom')
    expect(() => parseScoreText('Boa 0, 20')).toThrow('Kan ikke læse')
    expect(() => parseScoreText('Boa: 0, abc')).toThrow('helt tal')
    expect(() => parseScoreText('Boa: 0, 20\nJake: 0')).toThrow('lige mange')
  })
})
