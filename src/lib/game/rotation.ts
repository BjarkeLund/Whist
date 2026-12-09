// Who sits out, and running totals.

import type { PlayerId } from './scoring'

/**
 * The player who sits out the round after `currentSitter`: the next one in seating order.
 * If the sitter was changed by hand for a round, pass the player who actually sat out,
 * and the rotation continues from them.
 * Returns null when there is no one to sit out (4 or fewer players).
 */
export function nextSitter(seating: PlayerId[], currentSitter: PlayerId | null): PlayerId | null {
  if (seating.length <= 4) return null
  if (currentSitter === null) return seating[0]
  const i = seating.indexOf(currentSitter)
  if (i === -1) throw new Error('Spilleren er ikke med i spillet')
  return seating[(i + 1) % seating.length]
}

/** The players who play a round: everyone except the one sitting out, in seating order. */
export function activePlayers(seating: PlayerId[], sitter: PlayerId | null): PlayerId[] {
  return sitter === null ? [...seating] : seating.filter((p) => p !== sitter)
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
 * For a round entered from paper: the player whose total did not change is taken to have sat out.
 * Returns null when no player, or more than one player, has 0 for the round.
 */
export function guessSitter(players: PlayerId[], deltas: Record<PlayerId, number>): PlayerId | null {
  const zero = players.filter((p) => (deltas[p] ?? 0) === 0)
  return zero.length === 1 ? zero[0] : null
}
