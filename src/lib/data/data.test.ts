import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { WhistDB, newId } from './db'
import { addPlayer, deletePlayer, listPlayers, renamePlayer, setPlayerArchived } from './players'
import { addRound, createSession, createSessionWithRounds, deleteSession, getRounds, listSessions, removeLastRound } from './sessions'
import { exportData, importData, parseExport } from './transfer'

let db: WhistDB

beforeEach(async () => {
  db = new WhistDB(`test-${newId()}`)
  await db.open()
})

async function fivePlayers(target = db) {
  const names = ['Boa', 'Jake', 'Mini', 'Mille', 'Frank']
  const players = []
  for (const n of names) players.push(await addPlayer(n, target))
  return players
}

describe('players', () => {
  it('adds, trims and sorts players', async () => {
    await addPlayer('  Mille ', db)
    await addPlayer('Boa', db)
    expect((await listPlayers(db)).map((p) => p.name)).toEqual(['Boa', 'Mille'])
  })

  it('rejects empty and duplicate names (ignoring case)', async () => {
    await addPlayer('Boa', db)
    await expect(addPlayer('  ', db)).rejects.toThrow()
    await expect(addPlayer('boa', db)).rejects.toThrow()
  })

  it('renames, but not to an existing name', async () => {
    const a = await addPlayer('Boa', db)
    await addPlayer('Jake', db)
    await renamePlayer(a.id, 'Bo', db)
    expect((await db.players.get(a.id))?.name).toBe('Bo')
    await expect(renamePlayer(a.id, 'JAKE', db)).rejects.toThrow()
  })

  it('hides archived players unless asked', async () => {
    const a = await addPlayer('Boa', db)
    await setPlayerArchived(a.id, true, db)
    expect(await listPlayers(db)).toHaveLength(0)
    expect(await listPlayers(db, true)).toHaveLength(1)
  })

  it('gives players different colours', async () => {
    const ps = await fivePlayers()
    expect(new Set(ps.map((p) => p.color)).size).toBe(5)
  })

  it('only deletes players who are in no games', async () => {
    const ps = await fivePlayers()
    const extra = await addPlayer('Gæst', db)
    await createSession({ date: '2026-12-01', hostId: ps[0].id, seating: ps.map((p) => p.id), source: 'manual' }, db)
    await expect(deletePlayer(ps[0].id, db)).rejects.toThrow()
    await deletePlayer(extra.id, db)
    expect(await db.players.get(extra.id)).toBeUndefined()
  })
})

describe('sessions and rounds', () => {
  it('adds rounds in order and undoes the last one', async () => {
    const ps = await fivePlayers()
    const s = await createSession({ date: '2026-12-01', hostId: null, seating: ps.map((p) => p.id), source: 'live' }, db)
    expect(s.status).toBe('live')
    await addRound(s.id, { sitterIds: [ps[0].id], deltas: { [ps[1].id]: 20 }, overridden: false }, db)
    await addRound(s.id, { sitterIds: [ps[1].id], deltas: { [ps[2].id]: 40 }, overridden: false }, db)
    expect((await getRounds(s.id, db)).map((r) => r.index)).toEqual([0, 1])
    await removeLastRound(s.id, db)
    expect((await getRounds(s.id, db)).map((r) => r.sitterIds)).toEqual([[ps[0].id]])
  })

  it('lists games newest first and deletes a game with its rounds', async () => {
    const ps = await fivePlayers()
    const seating = ps.map((p) => p.id)
    const old = await createSessionWithRounds({ date: '2026-01-01', hostId: null, seating, source: 'manual' }, [
      { sitterIds: [], deltas: {}, overridden: false },
    ], db)
    await createSession({ date: '2026-06-01', hostId: null, seating, source: 'manual' }, db)
    expect((await listSessions(db)).map((s) => s.date)).toEqual(['2026-06-01', '2026-01-01'])
    await deleteSession(old.id, db)
    expect(await db.rounds.count()).toBe(0)
  })

  it('rejects games with too few or repeated players', async () => {
    const ps = await fivePlayers()
    await expect(createSession({ date: '2026-01-01', hostId: null, seating: [ps[0].id, ps[1].id, ps[2].id], source: 'manual' }, db)).rejects.toThrow()
    await expect(createSession({ date: '2026-01-01', hostId: null, seating: [ps[0].id, ps[0].id, ps[1].id, ps[2].id], source: 'manual' }, db)).rejects.toThrow()
  })
})

describe('export and import', () => {
  async function gameIn(target: WhistDB) {
    const ps = await fivePlayers(target)
    const [boa, jake, mini, mille, frank] = ps.map((p) => p.id)
    const session = await createSessionWithRounds(
      { date: '2026-12-01', hostId: boa, seating: [boa, jake, mini, mille, frank], source: 'live' },
      [
        {
          sitterIds: [boa],
          deltas: { [jake]: 20, [mini]: 20, [mille]: -20, [frank]: -20 },
          call: { callerId: jake, partnerId: mini, call: { kind: 'trump', type: 'gode', level: 8 }, stik: 8 },
          overridden: false,
        },
      ],
      target,
    )
    return { ps, session }
  }

  it('round-trips a game into an empty app', async () => {
    const { session } = await gameIn(db)
    const file = parseExport(JSON.parse(JSON.stringify(await exportData(undefined, db))))

    const other = new WhistDB(`test-${newId()}`)
    const result = await importData(file, other)
    expect(result).toEqual({ sessionsAdded: 1, sessionsSkipped: 0, playersAdded: 5, playersMatched: 0 })
    expect((await getRounds(session.id, other))[0].call?.stik).toBe(8)
  })

  it('skips games that are already there', async () => {
    await gameIn(db)
    const file = await exportData(undefined, db)
    const result = await importData(file, db)
    expect(result.sessionsAdded).toBe(0)
    expect(result.sessionsSkipped).toBe(1)
    expect(await db.sessions.count()).toBe(1)
  })

  it('matches players by name and rewrites their IDs everywhere', async () => {
    const { session } = await gameIn(db)
    const file = await exportData([session.id], db)

    // Another phone with the same people, created separately (different IDs, different case).
    const other = new WhistDB(`test-${newId()}`)
    const localBoa = await addPlayer('boa', other)
    const result = await importData(file, other)
    expect(result.playersMatched).toBe(1)
    expect(result.playersAdded).toBe(4)
    expect(await other.players.count()).toBe(5)

    const imported = await other.sessions.get(session.id)
    expect(imported?.hostId).toBe(localBoa.id)
    expect(imported?.seating[0]).toBe(localBoa.id)
    const [round] = await getRounds(session.id, other)
    expect(round.sitterIds).toEqual([localBoa.id])
    expect(Object.keys(round.deltas)).not.toContain(file.players.find((p) => p.name === 'Boa')!.id)
  })

  it('exports only the players in the chosen games', async () => {
    const { session } = await gameIn(db)
    await addPlayer('Gæst', db)
    const file = await exportData([session.id], db)
    expect(file.players).toHaveLength(5)
    expect(file.sessions).toHaveLength(1)
  })

  it('does not import a second game in progress', async () => {
    const { session } = await gameIn(db)
    const file = await exportData([session.id], db)
    const other = new WhistDB(`test-${newId()}`)
    const ps = await fivePlayers(other)
    await createSession({ date: '2026-12-05', hostId: null, seating: ps.map((p) => p.id), source: 'live' }, other)
    await importData(file, other)
    expect((await other.sessions.get(session.id))?.status).toBe('finished')
  })

  it('rejects files that are not whist exports', () => {
    expect(() => parseExport({ hello: 1 })).toThrow('ikke en whist-eksport')
    expect(() => parseExport({ app: 'whist', version: 99, players: [], sessions: [] })).toThrow('version')
    expect(() =>
      parseExport({ app: 'whist', version: 1, players: [], sessions: [{ id: 'x', date: '2026-01-01', seating: ['nobody'], rounds: [] }] }),
    ).toThrow('mangler spillere')
  })
})
