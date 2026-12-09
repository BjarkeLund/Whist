import { describe, expect, it } from 'vitest'
import { baseValue, callLabel, callLadder, callRank, type Call } from './calls'
import { roundSum, scoreRound } from './scoring'

const P = ['A', 'B', 'C', 'D'] // A is always the caller below

const trump = (level: number, type: 'almindelige' | 'halve' | 'gode' | 'vip', vipFlips?: number): Call => ({
  kind: 'trump',
  type,
  level,
  vipFlips,
})
const sol = (type: 'sol' | 'ren' | 'bordlaegger' | 'ultimativ'): Call => ({ kind: 'sol', type })

describe('baseValue', () => {
  it('almindelige: 5 at 7, doubling per level', () => {
    expect([7, 8, 9, 10, 11, 12, 13].map((l) => baseValue(trump(l, 'almindelige')))).toEqual([
      5, 10, 20, 40, 80, 160, 320,
    ])
  })

  it('halve and gode: twice almindelige', () => {
    for (const type of ['halve', 'gode'] as const) {
      expect([7, 8, 9, 13].map((l) => baseValue(trump(l, type)))).toEqual([10, 20, 40, 640])
    }
  })

  it('vip: doubles per extra card flipped', () => {
    expect(baseValue(trump(7, 'vip'))).toBe(10)
    expect(baseValue(trump(7, 'vip', 1))).toBe(10)
    expect(baseValue(trump(7, 'vip', 2))).toBe(20)
    expect(baseValue(trump(7, 'vip', 3))).toBe(40)
    expect(baseValue(trump(9, 'vip', 3))).toBe(160)
  })

  it('sol variants have fixed values', () => {
    expect(baseValue(sol('sol'))).toBe(40)
    expect(baseValue(sol('ren'))).toBe(80)
    expect(baseValue(sol('bordlaegger'))).toBe(180)
    expect(baseValue(sol('ultimativ'))).toBe(360)
  })

  it('rejects invalid levels and flips', () => {
    expect(() => baseValue(trump(6, 'almindelige'))).toThrow()
    expect(() => baseValue(trump(14, 'gode'))).toThrow()
    expect(() => baseValue(trump(8, 'vip', 4))).toThrow()
  })
})

describe('normal partnership', () => {
  it('made exactly: ×1, caller and partner win, opponents lose', () => {
    const r = scoreRound({ players: P, caller: 'A', partner: 'B', call: trump(8, 'gode'), stik: 8 })
    expect(r.won).toBe(true)
    expect(r.deltas).toEqual({ A: 20, B: 20, C: -20, D: -20 })
    expect(roundSum(r.deltas)).toBe(0)
  })

  it('each stik over adds one more base', () => {
    const r = scoreRound({ players: P, caller: 'A', partner: 'C', call: trump(7, 'almindelige'), stik: 10 })
    expect(r.amount).toBe(20) // 5 × 4
    expect(r.deltas).toEqual({ A: 20, C: 20, B: -20, D: -20 })
  })

  it('lost: each stik short costs one base', () => {
    const r = scoreRound({ players: P, caller: 'A', partner: 'B', call: trump(9, 'halve'), stik: 7 })
    expect(r.won).toBe(false)
    expect(r.deltas).toEqual({ A: -80, B: -80, C: 80, D: 80 }) // 40 × 2
    expect(roundSum(r.deltas)).toBe(0)
  })

  it('one short is ×1', () => {
    const r = scoreRound({ players: P, caller: 'A', partner: 'B', call: trump(8, 'almindelige'), stik: 7 })
    expect(r.deltas.A).toBe(-10)
  })

  it('vip with 3 flips', () => {
    const r = scoreRound({ players: P, caller: 'A', partner: 'D', call: trump(7, 'vip', 3), stik: 8 })
    expect(r.deltas).toEqual({ A: 80, D: 80, B: -80, C: -80 }) // 40 × 2
  })
})

describe('selvmakker', () => {
  it('won: caller takes from all three (8 gode, 9 stik → +120, −40 each)', () => {
    const r = scoreRound({ players: P, caller: 'A', partner: null, call: trump(8, 'gode'), stik: 9 })
    expect(r.deltas).toEqual({ A: 120, B: -40, C: -40, D: -40 })
    expect(roundSum(r.deltas)).toBe(0)
  })

  it('lost: caller pays once, each opponent still gains (8 gode, 6 stik → −40, +40 each)', () => {
    const r = scoreRound({ players: P, caller: 'A', partner: null, call: trump(8, 'gode'), stik: 6 })
    expect(r.deltas).toEqual({ A: -40, B: 40, C: 40, D: 40 })
    expect(roundSum(r.deltas)).toBe(80) // +2X
  })
})

describe('sol', () => {
  it('sol won with 0 or 1 stik: +3 × 40, −40 each', () => {
    for (const stik of [0, 1]) {
      const r = scoreRound({ players: P, caller: 'A', partner: null, call: sol('sol'), stik })
      expect(r.deltas).toEqual({ A: 120, B: -40, C: -40, D: -40 })
    }
  })

  it('sol lost: one base per stik over 1', () => {
    const r = scoreRound({ players: P, caller: 'A', partner: null, call: sol('sol'), stik: 3 })
    expect(r.won).toBe(false)
    expect(r.deltas).toEqual({ A: -80, B: 80, C: 80, D: 80 })
    expect(roundSum(r.deltas)).toBe(160)
  })

  it('ren sol: any stik loses', () => {
    expect(scoreRound({ players: P, caller: 'A', partner: null, call: sol('ren'), stik: 0 }).deltas).toEqual({
      A: 240,
      B: -80,
      C: -80,
      D: -80,
    })
    expect(scoreRound({ players: P, caller: 'A', partner: null, call: sol('ren'), stik: 1 }).deltas).toEqual({
      A: -80,
      B: 80,
      C: 80,
      D: 80,
    })
  })

  it('bordlægger and ultimativ', () => {
    expect(scoreRound({ players: P, caller: 'A', partner: null, call: sol('bordlaegger'), stik: 0 }).deltas.A).toBe(540)
    expect(scoreRound({ players: P, caller: 'A', partner: null, call: sol('bordlaegger'), stik: 2 }).deltas).toEqual({
      A: -360,
      B: 360,
      C: 360,
      D: 360,
    })
    expect(scoreRound({ players: P, caller: 'A', partner: null, call: sol('ultimativ'), stik: 0 }).deltas.A).toBe(1080)
    expect(scoreRound({ players: P, caller: 'A', partner: null, call: sol('ultimativ'), stik: 1 }).deltas.A).toBe(-360)
  })

  it('cannot have a partner', () => {
    expect(() => scoreRound({ players: P, caller: 'A', partner: 'B', call: sol('sol'), stik: 0 })).toThrow()
  })
})

describe('input checks', () => {
  it('rejects bad rounds', () => {
    const call = trump(7, 'almindelige')
    expect(() => scoreRound({ players: ['A', 'B', 'C'], caller: 'A', partner: 'B', call, stik: 7 })).toThrow()
    expect(() => scoreRound({ players: P, caller: 'E', partner: 'B', call, stik: 7 })).toThrow()
    expect(() => scoreRound({ players: P, caller: 'A', partner: 'E', call, stik: 7 })).toThrow()
    expect(() => scoreRound({ players: P, caller: 'A', partner: 'A', call, stik: 7 })).toThrow()
    expect(() => scoreRound({ players: P, caller: 'A', partner: 'B', call, stik: 14 })).toThrow()
    expect(() => scoreRound({ players: P, caller: 'A', partner: 'B', call, stik: -1 })).toThrow()
  })
})

describe('call ladder', () => {
  const labels = callLadder().map(callLabel)

  it('has 28 trump calls and 4 sol calls', () => {
    expect(labels).toHaveLength(32)
  })

  it('starts and ends correctly', () => {
    expect(labels.slice(0, 5)).toEqual(['7 almindelige', '7 halve', '7 gode', '7 vip', '8 almindelige'])
    expect(labels.at(-1)).toBe('13 vip')
  })

  it('puts each sol right after the matching almindelige', () => {
    expect(labels.slice(labels.indexOf('9 almindelige'), labels.indexOf('9 almindelige') + 3)).toEqual([
      '9 almindelige',
      'Sol',
      '9 halve',
    ])
    expect(labels[labels.indexOf('10 almindelige') + 1]).toBe('Ren sol')
    expect(labels[labels.indexOf('11 almindelige') + 1]).toBe('Bordlægger sol')
    expect(labels[labels.indexOf('12 almindelige') + 1]).toBe('Ultimativ bordlægger sol')
  })

  it('ranks calls', () => {
    expect(callRank(trump(8, 'almindelige'))).toBeGreaterThan(callRank(trump(7, 'vip')))
    expect(callRank(sol('sol'))).toBeGreaterThan(callRank(trump(9, 'almindelige')))
    expect(callRank(sol('sol'))).toBeLessThan(callRank(trump(9, 'halve')))
    expect(callRank(trump(9, 'vip', 3))).toBe(callRank(trump(9, 'vip')))
  })

  it('labels vip flips', () => {
    expect(callLabel(trump(9, 'vip', 2))).toBe('9 vip (2 kort)')
    expect(callLabel(trump(9, 'vip', 1))).toBe('9 vip')
  })
})
