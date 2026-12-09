import { describe, expect, it } from 'vitest'
import {
  activePlayers,
  deltasFromTotals,
  guessSitters,
  nextDealer,
  rotationPlan,
  runningTotals,
  sittersFor,
} from './rotation'

const seating = ['Boa', 'Jake', 'Mini', 'Mille', 'Frank']

describe('rotation', () => {
  it('5 players: the dealer sits out, and the deal passes on, wrapping around', () => {
    expect(sittersFor(seating, 'Boa')).toEqual(['Boa'])
    expect(nextDealer(seating, 'Boa')).toBe('Jake')
    expect(nextDealer(seating, 'Frank')).toBe('Boa')
    expect(rotationPlan(seating, 'Mille', 4)).toEqual([['Mille'], ['Frank'], ['Boa'], ['Jake']])
  })

  it('continues from a hand-picked sitter', () => {
    // Round 2 should be Jake, but Mille sits out instead; round 3 continues after Mille.
    expect(nextDealer(seating, 'Mille')).toBe('Frank')
  })

  it('4 players: nobody sits out', () => {
    expect(sittersFor(['A', 'B', 'C', 'D'], 'A')).toEqual([])
  })

  it('6 players: two sit out, so 4 always play', () => {
    const six = ['A', 'B', 'C', 'D', 'E', 'F']
    expect(sittersFor(six, 'F')).toEqual(['F', 'A'])
    expect(activePlayers(six, sittersFor(six, 'F'))).toEqual(['B', 'C', 'D', 'E'])
  })

  it('activePlayers keeps seating order', () => {
    expect(activePlayers(seating, ['Mini'])).toEqual(['Boa', 'Jake', 'Mille', 'Frank'])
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
    expect(deltas.map((d) => guessSitters(seating, d))).toEqual([['Boa'], ['Jake'], ['Mini']])
  })

  it('gives no guess when it is ambiguous', () => {
    expect(guessSitters(seating, { Boa: 0, Jake: 0, Mini: 20, Mille: -20, Frank: 0 })).toBeNull()
  })
})
