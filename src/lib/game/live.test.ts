import { describe, expect, it } from 'vitest'
import { dealerOf, roundLineup, scoreLiveRound, upcomingDealer } from './live'

const seating = ['Boa', 'Jake', 'Mini', 'Mille', 'Frank']

describe('upcomingDealer', () => {
  it('starts with the chosen first dealer', () => {
    expect(upcomingDealer(seating, { firstDealerId: 'Mini' })).toBe('Mini')
  })

  it('moves one seat on from the last round', () => {
    expect(upcomingDealer(seating, { firstDealerId: 'Boa', lastSitters: ['Frank'] })).toBe('Boa')
    expect(upcomingDealer(seating, { firstDealerId: 'Boa', lastSitters: ['Boa'] })).toBe('Jake')
  })

  it('uses a hand-picked dealer first', () => {
    expect(upcomingDealer(seating, { firstDealerId: 'Boa', lastSitters: ['Boa'], dealerOverride: 'Mille' })).toBe(
      'Mille',
    )
  })

  it('works with 6 players (two sit out)', () => {
    const six = [...seating, 'Gæst']
    expect(dealerOf(six, ['Gæst', 'Boa'])).toBe('Gæst')
    expect(upcomingDealer(six, { lastSitters: ['Boa', 'Gæst'] })).toBe('Boa')
  })
})

describe('roundLineup', () => {
  it('splits the table into sitters and the four who play', () => {
    expect(roundLineup(seating, 'Mini')).toEqual({ sitters: ['Mini'], active: ['Boa', 'Jake', 'Mille', 'Frank'] })
  })
})

describe('scoreLiveRound', () => {
  it('gives the sitter 0 and scores the four players', () => {
    const r = scoreLiveRound({
      seating,
      sitters: ['Boa'],
      caller: 'Jake',
      partner: null,
      call: { kind: 'trump', type: 'gode', level: 8 },
      stik: 9,
    })
    expect(r.deltas).toEqual({ Boa: 0, Jake: 120, Mini: -40, Mille: -40, Frank: -40 })
  })

  it('refuses a caller who sits out', () => {
    expect(() =>
      scoreLiveRound({
        seating,
        sitters: ['Boa'],
        caller: 'Boa',
        partner: null,
        call: { kind: 'sol', type: 'sol' },
        stik: 0,
      }),
    ).toThrow()
  })
})
