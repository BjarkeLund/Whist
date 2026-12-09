// Who sits out, and running totals.
//
// Exactly 4 players play each round. With more players at the table, the rest sit out:
// the dealer, plus (with 6+) the next players after the dealer in seating order.
// The dealer moves one seat on each round.

import type { PlayerId } from './scoring'

export const ACTIVE_PER_ROUND = 4
export const MIN_PLAYERS = 4

/** How many sit out each round. */
export function sitOutCount(seating: PlayerId[]): number {
  return Math.max(0, seating.length - ACTIVE_PER_ROUND)
}

/** The players who sit out when `dealer` deals: the dealer and the next ones in seating order. */
export function sittersFor(seating: PlayerId[], dealer: PlayerId): PlayerId[] {
  const count = sitOutCount(seating)
  if (count === 0) return []
  const i = seating.indexOf(dealer)
  if (i === -1) throw new Error('Spilleren er ikke med i spillet')
  return Array.from({ length: count }, (_, k) => seating[(i + k) % seating.length])
}

/**
 * The next dealer: the seat after `dealer`.
 * If the sitter was changed by hand for a round, pass the player who actually sat out (dealt),
 * and the rotation continues from them.
 */
export function nextDealer(seating: PlayerId[], dealer: PlayerId): PlayerId {
  const i = seating.indexOf(dealer)
  if (i === -1) throw new Error('Spilleren er ikke med i spillet')
  return seating[(i + 1) % seating.length]
}

/** Who sits out in each of `rounds` rounds, when `firstDealer` deals the first one. */
export function rotationPlan(seating: PlayerId[], firstDealer: PlayerId, rounds: number): PlayerId[][] {
  const plan: PlayerId[][] = []
  let dealer = firstDealer
  for (let r = 0; r < rounds; r++) {
    plan.push(sittersFor(seating, dealer))
    dealer = nextDealer(seating, dealer)
  }
  return plan
}

/** The players who play a round: everyone except those sitting out, in seating order. */
export function activePlayers(seating: PlayerId[], sitters: PlayerId[]): PlayerId[] {
  return seating.filter((p) => !sitters.includes(p))
}

/**
 * Running totals after each round.
 * Returns one entry per round; every player in `players` is present, starting from 0.
 */
export function runningTotals(
  players: PlayerId[],
  rounds: Record<PlayerId, number>[],
): Record<PlayerId, number>[] {
  const totals: Record<PlayerId, number> = Object.fromEntries(players.map((p) => [p, 0]))
  return rounds.map((deltas) => {
    for (const p of players) totals[p] += deltas[p] ?? 0
    return { ...totals }
  })
}

/**
 * Per-round points from running totals, as written on the paper score sheet.
 * The inverse of `runningTotals`.
 */
export function deltasFromTotals(
  players: PlayerId[],
  totals: Record<PlayerId, number>[],
): Record<PlayerId, number>[] {
  return totals.map((row, i) => {
    const prev = i === 0 ? undefined : totals[i - 1]
    return Object.fromEntries(players.map((p) => [p, (row[p] ?? 0) - (prev?.[p] ?? 0)]))
  })
}

/**
 * For a round entered from paper: the players whose total did not change are taken to have sat out.
 * Returns null unless exactly the expected number of players got 0.
 */
export function guessSitters(seating: PlayerId[], deltas: Record<PlayerId, number>): PlayerId[] | null {
  const zero = seating.filter((p) => (deltas[p] ?? 0) === 0)
  return zero.length === sitOutCount(seating) ? zero : null
}
