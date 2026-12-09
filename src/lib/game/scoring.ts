// Points for one round, from the call, who played it and how many stik the caller's side took.

import { baseValue, SOL_MAX_STIK, MAX_LEVEL, type Call } from './calls'

export type PlayerId = string

export type RoundInput = {
  /** The four players in the round (not the one sitting out). */
  players: PlayerId[]
  caller: PlayerId
  /** The caller's partner, or null when the caller is selvmakker. Always null for Sol. */
  partner: PlayerId | null
  call: Call
  /** Stik taken by the caller's side (caller + partner, or the caller alone). 0–13. */
  stik: number
}

export type RoundResult = {
  won: boolean
  /** base × multiplier: the amount one opponent wins or loses. */
  amount: number
  /** Points per player in the round. Sums to 0, except when a selvmakker or Sol caller loses. */
  deltas: Record<PlayerId, number>
}

export function scoreRound(input: RoundInput): RoundResult {
  const { players, caller, partner, call, stik } = input

  if (players.length !== 4) throw new Error(`En runde skal have 4 spillere, fik ${players.length}`)
  if (new Set(players).size !== 4) throw new Error('Den samme spiller er med to gange')
  if (!players.includes(caller)) throw new Error('Melderen er ikke med i runden')
  if (partner !== null) {
    if (partner === caller) throw new Error('Brug partner = null for selvmakker')
    if (!players.includes(partner)) throw new Error('Makkeren er ikke med i runden')
    if (call.kind === 'sol') throw new Error('Sol spilles altid som selvmakker')
  }
  if (!Number.isInteger(stik) || stik < 0 || stik > MAX_LEVEL) {
    throw new RangeError(`Antal stik skal være 0–13, fik ${stik}`)
  }

  const base = baseValue(call)
  let won: boolean
  let multiplier: number

  if (call.kind === 'sol') {
    // Sol: the caller wants as few stik as possible. Each stik over the limit costs one base.
    const max = SOL_MAX_STIK[call.type]
    won = stik <= max
    multiplier = won ? 1 : stik - max
  } else {
    // Each stik over the call adds one more base; each stik short costs one base.
    won = stik >= call.level
    multiplier = won ? stik - call.level + 1 : call.level - stik
  }

  const amount = base * multiplier
  const sign = won ? 1 : -1
  const deltas: Record<PlayerId, number> = {}
  const opponents = players.filter((p) => p !== caller && p !== partner)

  if (partner !== null) {
    // Partnership: two against two, zero-sum.
    deltas[caller] = sign * amount
    deltas[partner] = sign * amount
  } else {
    // Selvmakker (and every Sol): a winning caller takes from all three opponents;
    // a losing caller only pays once, while each opponent still gains.
    deltas[caller] = won ? 3 * amount : -amount
  }
  for (const p of opponents) deltas[p] = -sign * amount

  return { won, amount, deltas }
}

/** Sum of a round's points: 0 for a normal round. */
export function roundSum(deltas: Record<PlayerId, number>): number {
  return Object.values(deltas).reduce((a, b) => a + b, 0)
}
