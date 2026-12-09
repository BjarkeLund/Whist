import { describe, expect, it } from 'vitest'
import { activePlayers, deltasFromTotals, guessSitter, nextSitter, runningTotals } from './rotation'

const seating = ['Boa', 'Jake', 'Mini', 'Mille', 'Frank']

describe('nextSitter', () => {
  it('passes to the next player in seating order and wraps around', () => {
    expect(nextSitter(seating, 'Boa')).toBe('Jake')
    expect(nextSitter(seating, 'Frank')).toBe('Boa')
  })

  it('continues from a hand-picked sitter', () => {
    // Round 1: Boa sits out. Round 2 should be Jake, but Mille sits out instead.
    // Round 3 then continues after Mille: Frank.
    expect(nextSitter(seating, 'Mille')).toBe('Frank')
  })

  it('starts with the first player when nobody has sat out yet', () => {
    expect(nextSitter(seating, null)).toBe('Boa')
  })

  it('has no sitter with 4 players', () => {
    expect(nextSitter(['A', 'B', 'C', 'D'], 'A')).toBeNull()
  })
})

describe('activePlayers', () => {
  it('leaves out the sitter, keeping seating order', () => {
    expect(activePlayers(seating, 'Mini')).toEqual(['Boa', 'Jake', 'Mille', 'Frank'])
  })
})

describe('running totals ↔ per-round points', () => {
  // The example from the first message (round 3 corrected), as written on paper.
  const totals = [
    { Boa: 0, Jake: -20, Mini: 20, Mille: -20, Frank: 20 },
    { Boa: -80, Jake: -20, Mini: -60, Mille: 60, Frank: 100 },
    { Boa: -240, Jake: -180, Mini: -60, Mille: 220, Frank: 260 },
  ]
  const deltas = deltasFromTotals(seating, totals)

  it('converts totals to per-round points', () => {
    expect(deltas[1]).toEqual({ Boa: -80, Jake: 0, Mini: -80, Mille: 80, Frank: 80 })
  })

  it('round-trips back to the same totals', () => {
    expect(runningTotals(seating, deltas)).toEqual(totals)
  })

  it('finds who sat out from the paper', () => {
    expect(deltas.map((d) => guessSitter(seating, d))).toEqual(['Boa', 'Jake', 'Mini'])
  })

  it('gives no guess when it is ambiguous', () => {
    expect(guessSitter(seating, { Boa: 0, Jake: 0, Mini: 20, Mille: -20, Frank: 0 })).toBeNull()
  })
})
