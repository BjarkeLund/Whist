import { db as defaultDb, newId, type Player, type WhistDB } from './db'

/** Chart colours, assigned to new players in turn. */
export const PLAYER_COLORS = [
  '#2a6fdb',
  '#e0782b',
  '#2f9e5a',
  '#c43d6b',
  '#7b55c7',
  '#b08a1e',
  '#1d9aa8',
  '#8a5a44',
]

export function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, ' ')
}

function sameName(a: string, b: string): boolean {
  return normalizeName(a).toLocaleLowerCase('da') === normalizeName(b).toLocaleLowerCase('da')
}

export async function listPlayers(db: WhistDB = defaultDb, includeArchived = false): Promise<Player[]> {
  const all = await db.players.toArray()
  return all
    .filter((p) => includeArchived || !p.archived)
    .sort((a, b) => a.name.localeCompare(b.name, 'da'))
}

export async function findPlayerByName(name: string, db: WhistDB = defaultDb): Promise<Player | undefined> {
  return (await db.players.toArray()).find((p) => sameName(p.name, name))
}

async function nextColor(db: WhistDB): Promise<string> {
  const count = await db.players.count()
  return PLAYER_COLORS[count % PLAYER_COLORS.length]
}

export async function addPlayer(name: string, db: WhistDB = defaultDb): Promise<Player> {
  const clean = normalizeName(name)
  if (!clean) throw new Error('Navnet må ikke være tomt')
  if (await findPlayerByName(clean, db)) throw new Error(`Der findes allerede en spiller ved navn ${clean}`)
  const player: Player = {
    id: newId(),
    name: clean,
    color: await nextColor(db),
    archived: false,
    createdAt: Date.now(),
  }
  await db.players.add(player)
  return player
}

export async function renamePlayer(id: string, name: string, db: WhistDB = defaultDb): Promise<void> {
  const clean = normalizeName(name)
  if (!clean) throw new Error('Navnet må ikke være tomt')
  const existing = await findPlayerByName(clean, db)
  if (existing && existing.id !== id) throw new Error(`Der findes allerede en spiller ved navn ${clean}`)
  await db.players.update(id, { name: clean })
}

export async function setPlayerArchived(id: string, archived: boolean, db: WhistDB = defaultDb): Promise<void> {
  await db.players.update(id, { archived })
}

export async function setPlayerColor(id: string, color: string, db: WhistDB = defaultDb): Promise<void> {
  await db.players.update(id, { color })
}

/** True when the player is part of at least one saved game. */
export async function playerHasGames(id: string, db: WhistDB = defaultDb): Promise<boolean> {
  return (await db.sessions.filter((s) => s.seating.includes(id) || s.hostId === id).count()) > 0
}

/** Deletes a player who is in no games. Players with games can only be archived. */
export async function deletePlayer(id: string, db: WhistDB = defaultDb): Promise<void> {
  if (await playerHasGames(id, db)) throw new Error('Spilleren er med i gemte spil og kan kun arkiveres')
  await db.players.delete(id)
}
