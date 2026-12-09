import { db as defaultDb, newId, type Round, type Session, type WhistDB } from './db'

export type NewSession = Pick<Session, 'date' | 'hostId' | 'seating' | 'source'> &
  Partial<Pick<Session, 'note' | 'status' | 'firstDealerId'>>
export type NewRound = Omit<Round, 'id' | 'sessionId' | 'index'>

export function today(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export async function createSession(input: NewSession, db: WhistDB = defaultDb): Promise<Session> {
  if (input.seating.length < 4) throw new Error('Et spil skal have mindst 4 spillere')
  if (new Set(input.seating).size !== input.seating.length) throw new Error('Den samme spiller er med to gange')
  const now = Date.now()
  const session: Session = {
    id: newId(),
    note: '',
    status: input.source === 'manual' ? 'finished' : 'live',
    ...input,
    createdAt: now,
    updatedAt: now,
  }
  await db.sessions.add(session)
  return session
}

/** Saves a whole game at once (used for games typed in from paper). */
export async function createSessionWithRounds(
  input: NewSession,
  rounds: NewRound[],
  db: WhistDB = defaultDb,
): Promise<Session> {
  return db.transaction('rw', db.sessions, db.rounds, async () => {
    const session = await createSession(input, db)
    await db.rounds.bulkAdd(rounds.map((r, index) => ({ ...r, id: newId(), sessionId: session.id, index })))
    return session
  })
}

/** Replaces a game's details and all its rounds (used when editing a game typed in from paper). */
export async function replaceSession(
  id: string,
  input: NewSession,
  rounds: NewRound[],
  db: WhistDB = defaultDb,
): Promise<void> {
  if (input.seating.length < 4) throw new Error('Et spil skal have mindst 4 spillere')
  await db.transaction('rw', db.sessions, db.rounds, async () => {
    await db.sessions.update(id, { ...input, updatedAt: Date.now() })
    await db.rounds.where('sessionId').equals(id).delete()
    await db.rounds.bulkAdd(rounds.map((r, index) => ({ ...r, id: newId(), sessionId: id, index })))
  })
}

export async function getSession(id: string, db: WhistDB = defaultDb): Promise<Session | undefined> {
  return db.sessions.get(id)
}

/** All games, newest first. */
export async function listSessions(db: WhistDB = defaultDb): Promise<Session[]> {
  const all = await db.sessions.toArray()
  return all.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
}

export async function getRounds(sessionId: string, db: WhistDB = defaultDb): Promise<Round[]> {
  return db.rounds.where('[sessionId+index]').between([sessionId, -Infinity], [sessionId, Infinity]).toArray()
}

export async function addRound(sessionId: string, round: NewRound, db: WhistDB = defaultDb): Promise<Round> {
  return db.transaction('rw', db.sessions, db.rounds, async () => {
    const index = await db.rounds.where('sessionId').equals(sessionId).count()
    const saved: Round = { ...round, id: newId(), sessionId, index }
    await db.rounds.add(saved)
    await db.sessions.update(sessionId, { updatedAt: Date.now() })
    return saved
  })
}

export async function updateRound(id: string, changes: Partial<NewRound>, db: WhistDB = defaultDb): Promise<void> {
  await db.rounds.update(id, changes)
}

/** Removes the last round (undo). Returns the removed round, if any. */
export async function removeLastRound(sessionId: string, db: WhistDB = defaultDb): Promise<Round | undefined> {
  return db.transaction('rw', db.sessions, db.rounds, async () => {
    const rounds = await getRounds(sessionId, db)
    const last = rounds.at(-1)
    if (last) {
      await db.rounds.delete(last.id)
      await db.sessions.update(sessionId, { updatedAt: Date.now() })
    }
    return last
  })
}

export async function updateSession(
  id: string,
  changes: Partial<Omit<Session, 'id' | 'createdAt'>>,
  db: WhistDB = defaultDb,
): Promise<void> {
  await db.sessions.update(id, { ...changes, updatedAt: Date.now() })
}

export async function deleteSession(id: string, db: WhistDB = defaultDb): Promise<void> {
  await db.transaction('rw', db.sessions, db.rounds, async () => {
    await db.rounds.where('sessionId').equals(id).delete()
    await db.sessions.delete(id)
  })
}

/**
 * All finished games with their rounds (oldest first, rounds in order), for statistics.
 * A game still in progress is left out so the numbers don't change mid-game.
 */
export async function loadFinishedGames(db: WhistDB = defaultDb): Promise<(Session & { rounds: Round[] })[]> {
  const [sessions, rounds] = await Promise.all([
    db.sessions.where('status').equals('finished').toArray(),
    db.rounds.toArray(),
  ])
  const bySession = new Map<string, Round[]>()
  for (const r of rounds) {
    const list = bySession.get(r.sessionId) ?? []
    list.push(r)
    bySession.set(r.sessionId, list)
  }
  return sessions
    .map((s) => ({ ...s, rounds: (bySession.get(s.id) ?? []).sort((a, b) => a.index - b.index) }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
}

/** The game currently being played, if any. */
export async function getLiveSession(db: WhistDB = defaultDb): Promise<Session | undefined> {
  return db.sessions.where('status').equals('live').first()
}
