// Calls ("meldinger"), their point values, labels and bidding order.

export type TrumpCallType = 'almindelige' | 'halve' | 'gode' | 'vip'
export type SolCallType = 'sol' | 'ren' | 'bordlaegger' | 'ultimativ'

export type TrumpCall = {
  kind: 'trump'
  type: TrumpCallType
  /** Number of stik called, 7–13. */
  level: number
  /** Vip only: cards flipped to find trump, 1–3. Each flip after the first doubles the value. */
  vipFlips?: number
}

export type SolCall = {
  kind: 'sol'
  type: SolCallType
}

export type Call = TrumpCall | SolCall

export const MIN_LEVEL = 7
export const MAX_LEVEL = 13
export const TRUMP_TYPES: TrumpCallType[] = ['almindelige', 'halve', 'gode', 'vip']
export const SOL_TYPES: SolCallType[] = ['sol', 'ren', 'bordlaegger', 'ultimativ']

/** Fixed base value for each Sol call. */
export const SOL_BASE: Record<SolCallType, number> = {
  sol: 40,
  ren: 80,
  bordlaegger: 180,
  ultimativ: 360,
}

/** Most stik the Sol caller may take and still win. */
export const SOL_MAX_STIK: Record<SolCallType, number> = {
  sol: 1,
  ren: 0,
  bordlaegger: 0,
  ultimativ: 0,
}

/** In the bidding order, each Sol call sits just above "<level> almindelige". */
const SOL_AFTER_LEVEL: Record<SolCallType, number> = {
  sol: 9,
  ren: 10,
  bordlaegger: 11,
  ultimativ: 12,
}

export const TRUMP_LABEL: Record<TrumpCallType, string> = {
  almindelige: 'almindelige',
  halve: 'halve',
  gode: 'gode',
  vip: 'vip',
}

export const SOL_LABEL: Record<SolCallType, string> = {
  sol: 'Sol',
  ren: 'Ren sol',
  bordlaegger: 'Bordlægger sol',
  ultimativ: 'Ultimativ bordlægger sol',
}

/**
 * Point value of a call before the stik multiplier ("base").
 * Almindelige: 5 at 7, doubling per level. Halve/Gode/Vip: twice that. Vip doubles again per extra flip.
 */
export function baseValue(call: Call): number {
  if (call.kind === 'sol') return SOL_BASE[call.type]
  assertLevel(call.level)
  let value = 5 * 2 ** (call.level - MIN_LEVEL)
  if (call.type !== 'almindelige') value *= 2
  if (call.type === 'vip') {
    const flips = call.vipFlips ?? 1
    if (!Number.isInteger(flips) || flips < 1 || flips > 3) {
      throw new RangeError(`Vip skal have 1–3 vendte kort, fik ${flips}`)
    }
    value *= 2 ** (flips - 1)
  }
  return value
}

/** Danish label, e.g. "8 gode", "9 vip (2 kort)", "Ren sol". */
export function callLabel(call: Call): string {
  if (call.kind === 'sol') return SOL_LABEL[call.type]
  const flips = call.type === 'vip' && (call.vipFlips ?? 1) > 1 ? ` (${call.vipFlips} kort)` : ''
  return `${call.level} ${TRUMP_LABEL[call.type]}${flips}`
}

/**
 * All calls in bidding order, lowest first:
 * 7A < 7H < 7G < 7V < 8A < … < 9A < Sol < 9H < … < 10A < Ren sol < 10H < … < 13V.
 * Vip flips are not part of the bidding order and are left out.
 */
export function callLadder(): Call[] {
  const ladder: Call[] = []
  for (let level = MIN_LEVEL; level <= MAX_LEVEL; level++) {
    for (const type of TRUMP_TYPES) {
      ladder.push({ kind: 'trump', type, level })
      if (type === 'almindelige') {
        for (const sol of SOL_TYPES) {
          if (SOL_AFTER_LEVEL[sol] === level) ladder.push({ kind: 'sol', type: sol })
        }
      }
    }
  }
  return ladder
}

/** Position in the bidding order (higher beats lower). */
export function callRank(call: Call): number {
  return callLadder().findIndex((c) =>
    c.kind === 'sol'
      ? call.kind === 'sol' && call.type === c.type
      : call.kind === 'trump' && call.type === c.type && call.level === c.level,
  )
}

function assertLevel(level: number) {
  if (!Number.isInteger(level) || level < MIN_LEVEL || level > MAX_LEVEL) {
    throw new RangeError(`Meldingen skal være ${MIN_LEVEL}–${MAX_LEVEL}, fik ${level}`)
  }
}
