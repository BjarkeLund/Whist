// Local database (IndexedDB via Dexie). Everything lives on the device.

import Dexie, { type Table } from 'dexie'
import type { Call } from '../game/calls'

export type Player = {
  id: string
  name: string
  /** Colour used for this player in charts. */
  color: string
  archived: boolean
  createdAt: number
}

export type Session = {
  /** Unique ID. Also the "tag" that stops the same game being imported twice. */
  id: string
  /** Date played, YYYY-MM-DD. */
  date: string
  hostId: string | null
  /** Players in seating order. */
  seating: string[]
  status: 'live' | 'finished'
  /** 'live' = played in the app with calls recorded; 'manual' = typed in from paper. */
  source: 'live' | 'manual'
  note: string
  /** Live games: who dealt (sat out) in the first round. */
  firstDealerId?: string | null
  /** Live games: dealer chosen by hand for the next round, instead of the normal rotation. */
  dealerOverride?: string | null
  createdAt: number
  updatedAt: number
}

export type RoundCall = {
  callerId: string
  partnerId: string | null
  call: Call
  stik: number
}

export type Round = {
  id: string
  sessionId: string
  /** 0-based position in the game. */
  index: number
  /** Players who sat out this round (none with 4 players, one with 5, …). */
  sitterIds: string[]
  /** Points per player this round. Players not listed got 0. */
  deltas: Record<string, number>
  /** Only for rounds played live. */
  call?: RoundCall
  /** True when the points were set by hand instead of calculated from the call. */
  overridden: boolean
}

export class WhistDB extends Dexie {
  players!: Table<Player, string>
  sessions!: Table<Session, string>
  rounds!: Table<Round, string>

  constructor(name = 'whist') {
    super(name)
    this.version(1).stores({
      players: 'id, name',
      sessions: 'id, date, status',
      rounds: 'id, sessionId, [sessionId+index]',
    })
  }
}

export const db = new WhistDB()

export function newId(): string {
  return crypto.randomUUID()
}

/** Ask the browser not to clear our data when the device is low on space. */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false
    if (await navigator.storage.persisted()) return true
    return await navigator.storage.persist()
  } catch {
    return false
  }
}
