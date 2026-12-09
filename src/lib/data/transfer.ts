// Export and import of games as JSON files, so data can be backed up or shared.
// Each game keeps its unique ID, so importing the same game twice is skipped.

import { db as defaultDb, type Player, type Round, type Session, type WhistDB } from './db'
import { findPlayerByName } from './players'

export const EXPORT_APP = 'whist'
export const EXPORT_VERSION = 1

export type ExportedSession = Session & { rounds: Round[] }

export type ExportFile = {
  app: typeof EXPORT_APP
  version: typeof EXPORT_VERSION
  exportedAt: string
  players: Player[]
  sessions: ExportedSession[]
}

export type ImportResult = {
  sessionsAdded: number
  sessionsSkipped: number
  playersAdded: number
  playersMatched: number
}

/** Builds an export of all data, or only the given games (with just the players in them). */
export async function exportData(sessionIds?: string[], db: WhistDB = defaultDb): Promise<ExportFile> {
  const sessions = sessionIds
    ? (await db.sessions.bulkGet(sessionIds)).filter((s): s is Session => !!s)
    : await db.sessions.toArray()

  const exported: ExportedSession[] = []
  for (const s of sessions) {
    const rounds = await db.rounds.where('sessionId').equals(s.id).sortBy('index')
    exported.push({ ...s, rounds })
  }

  let players = await db.players.toArray()
  if (sessionIds) {
    const used = new Set(sessions.flatMap((s) => [...s.seating, ...(s.hostId ? [s.hostId] : [])]))
    players = players.filter((p) => used.has(p.id))
  }

  return { app: EXPORT_APP, version: EXPORT_VERSION, exportedAt: new Date().toISOString(), players, sessions: exported }
}

/** Checks that parsed JSON looks like one of our export files. Throws a Danish message if not. */
export function parseExport(data: unknown): ExportFile {
  const f = data as Partial<ExportFile> | null
  if (!f || typeof f !== 'object' || f.app !== EXPORT_APP) throw new Error('Filen er ikke en whist-eksport')
  if (f.version !== EXPORT_VERSION) throw new Error(`Ukendt filversion: ${String(f.version)}`)
  if (!Array.isArray(f.players) || !Array.isArray(f.sessions)) throw new Error('Filen mangler spillere eller spil')

  for (const p of f.players) {
    if (typeof p?.id !== 'string' || typeof p?.name !== 'string') throw new Error('Filen har en ugyldig spiller')
  }
  const playerIds = new Set(f.players.map((p) => p.id))
  for (const s of f.sessions) {
    if (typeof s?.id !== 'string' || typeof s?.date !== 'string' || !Array.isArray(s?.seating) || !Array.isArray(s?.rounds)) {
      throw new Error('Filen har et ugyldigt spil')
    }
    if (!s.seating.every((id) => playerIds.has(id))) throw new Error(`Spillet fra ${s.date} mangler spillere i filen`)
    for (const r of s.rounds) {
      if (typeof r?.index !== 'number' || typeof r?.deltas !== 'object' || r.deltas === null) {
        throw new Error(`Spillet fra ${s.date} har en ugyldig runde`)
      }
    }
  }
  return f as ExportFile
}

/**
 * Adds the games in the file that are not already here.
 * Players are matched by ID, then by name (ignoring case); unknown players are created.
 */
export async function importData(file: ExportFile, db: WhistDB = defaultDb): Promise<ImportResult> {
  const result: ImportResult = { sessionsAdded: 0, sessionsSkipped: 0, playersAdded: 0, playersMatched: 0 }

  await db.transaction('rw', db.players, db.sessions, db.rounds, async () => {
    // Map each player ID in the file to a player ID here.
    const idMap = new Map<string, string>()
    for (const p of file.players) {
      const byId = await db.players.get(p.id)
      const local = byId ?? (await findPlayerByName(p.name, db))
      if (local) {
        idMap.set(p.id, local.id)
        result.playersMatched++
      } else {
        await db.players.add({
          id: p.id,
          name: p.name,
          color: p.color,
          archived: !!p.archived,
          createdAt: p.createdAt ?? Date.now(),
        })
        idMap.set(p.id, p.id)
        result.playersAdded++
      }
    }
    const map = (id: string) => idMap.get(id) ?? id
    const mapNullable = (id: string | null) => (id === null ? null : map(id))

    const hasLive = (await db.sessions.where('status').equals('live').count()) > 0

    for (const { rounds, ...s } of file.sessions) {
      if (await db.sessions.get(s.id)) {
        result.sessionsSkipped++
        continue
      }
      await db.sessions.add({
        ...s,
        hostId: mapNullable(s.hostId ?? null),
        seating: s.seating.map(map),
        firstDealerId: mapNullable(s.firstDealerId ?? null),
        dealerOverride: mapNullable(s.dealerOverride ?? null),
        // Only one game can be in progress at a time.
        status: s.status === 'live' && !hasLive ? 'live' : 'finished',
      })
      await db.rounds.bulkPut(
        rounds.map((r) => ({
          ...r,
          sessionId: s.id,
          sitterIds: (r.sitterIds ?? []).map(map),
          deltas: Object.fromEntries(Object.entries(r.deltas).map(([id, v]) => [map(id), v])),
          call: r.call && { ...r.call, callerId: map(r.call.callerId), partnerId: mapNullable(r.call.partnerId) },
        })),
      )
      result.sessionsAdded++
    }
  })

  return result
}

/** File name like "whist-backup-2026-12-09.json". */
export function exportFileName(kind: 'backup' | 'spil', date = new Date()): string {
  return `whist-${kind}-${date.toISOString().slice(0, 10)}.json`
}

/**
 * Hands a file to the user: the share sheet on iPhone (save to Filer, AirDrop, Beskeder …),
 * otherwise a normal download.
 */
export async function shareOrDownload(data: ExportFile, fileName: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const json = JSON.stringify(data, null, 2)
  const file = new File([json], fileName, { type: 'application/json' })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return 'shared'
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled'
      // Sharing failed for another reason: fall back to a download.
    }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return 'downloaded'
}
