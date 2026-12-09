// Helpers for a game played live in the app.

import { callLabel, type Call } from './calls'
import { activePlayers, nextDealer, sittersFor } from './rotation'
import { scoreRound, type PlayerId } from './scoring'

/** The player who dealt, given who sat out (works for any number of sitters). */
export function dealerOf(seating: PlayerId[], sitters: PlayerId[]): PlayerId | null {
  if (sitters.length === 0) return null
  return (
    seating.find((d) => {
      const s = sittersFor(seating, d)
      return s.length === sitters.length && s.every((x) => sitters.includes(x))
    }) ?? null
  )
}

/**
 * Who deals the next round:
 * a hand-picked dealer if set, otherwise the seat after the last round's dealer,
 * otherwise the first dealer chosen at the start.
 */
export function upcomingDealer(
  seating: PlayerId[],
  opts: { firstDealerId?: PlayerId | null; dealerOverride?: PlayerId | null; lastSitters?: PlayerId[] | null },
): PlayerId {
  if (opts.dealerOverride && seating.includes(opts.dealerOverride)) return opts.dealerOverride
  if (opts.lastSitters && opts.lastSitters.length > 0) {
    const last = dealerOf(seating, opts.lastSitters)
    if (last) return nextDealer(seating, last)
  }
  if (opts.firstDealerId && seating.includes(opts.firstDealerId)) return opts.firstDealerId
  return seating[0]
}

/** The players who sit out and the four who play, when `dealer` deals. */
export function roundLineup(seating: PlayerId[], dealer: PlayerId) {
  const sitters = sittersFor(seating, dealer)
  return { sitters, active: activePlayers(seating, sitters) }
}

/** "Jake: 8 gode med Mini · 9 stik", "Boa: 9 vip (selvmakker) · 7 stik", "Mille: Ren sol · 0 stik". */
export function describeCall(
  rc: { callerId: PlayerId; partnerId: PlayerId | null; call: Call; stik: number },
  name: (id: PlayerId) => string,
): string {
  const partner = rc.partnerId ? ` med ${name(rc.partnerId)}` : rc.call.kind === 'trump' ? ' (selvmakker)' : ''
  return `${name(rc.callerId)}: ${callLabel(rc.call)}${partner} · ${rc.stik} stik`
}

export type LiveRoundInput = {
  seating: PlayerId[]
  sitters: PlayerId[]
  caller: PlayerId
  partner: PlayerId | null
  call: Call
  stik: number
}

/** Points for a live round, for every player at the table (sitters get 0). */
export function scoreLiveRound(input: LiveRoundInput) {
  const players = activePlayers(input.seating, input.sitters)
  const result = scoreRound({ players, caller: input.caller, partner: input.partner, call: input.call, stik: input.stik })
  const deltas: Record<PlayerId, number> = {}
  for (const p of input.seating) deltas[p] = result.deltas[p] ?? 0
  return { ...result, deltas }
}
