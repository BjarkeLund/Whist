// Summary numbers for one game: final standings and highlights.

import { runningTotals } from './rotation'
import type { PlayerId } from './scoring'

export type Standing = { playerId: PlayerId; total: number; rank: number }

export type RoundExtreme = { playerId: PlayerId; round: number; points: number }

export type GameSummary = {
  rounds: number
  /** Running totals after each round. */
  totals: Record<PlayerId, number>[]
  /** Highest total first. Equal totals share a rank. */
  standings: Standing[]
  /** Players with the highest final total (more than one on a tie). Empty before any round. */
  winners: PlayerId[]
  biggestGain: RoundExtreme | null
  biggestLoss: RoundExtreme | null
}

export function summarize(seating: PlayerId[], deltas: Record<PlayerId, number>[]): GameSummary {
  const totals = runningTotals(seating, deltas)
  const final = totals.at(-1) ?? Object.fromEntries(seating.map((p) => [p, 0]))

  const sorted = [...seating].sort((a, b) => final[b] - final[a])
  const standings: Standing[] = []
  sorted.forEach((playerId, i) => {
    const prev = standings[i - 1]
    const rank = prev && final[prev.playerId] === final[playerId] ? prev.rank : i + 1
    standings.push({ playerId, total: final[playerId], rank })
  })

  let biggestGain: RoundExtreme | null = null
  let biggestLoss: RoundExtreme | null = null
  deltas.forEach((d, round) => {
    for (const playerId of seating) {
      const points = d[playerId] ?? 0
      if (points > 0 && (!biggestGain || points > biggestGain.points)) biggestGain = { playerId, round, points }
      if (points < 0 && (!biggestLoss || points < biggestLoss.points)) biggestLoss = { playerId, round, points }
    }
  })

  return {
    rounds: deltas.length,
    totals,
    standings,
    winners: deltas.length ? standings.filter((s) => s.rank === 1).map((s) => s.playerId) : [],
    biggestGain,
    biggestLoss,
  }
}

/** "+120", "−40", "0" (with a real minus sign). */
export function formatPoints(n: number): string {
  if (n > 0) return `+${n}`
  if (n < 0) return `−${Math.abs(n)}`
  return '0'
}

/** "tir. 9. dec. 2026" */
export function formatDate(date: string, withWeekday = true): string {
  const d = new Date(`${date}T12:00:00`)
  if (Number.isNaN(d.getTime())) return date
  return d.toLocaleDateString('da-DK', {
    ...(withWeekday ? { weekday: 'short' as const } : {}),
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

/**
 * Reads the text format "Boa: 0, -80, -240" (one player per line, running totals).
 * Returns names in line order and their totals. Throws a Danish message on bad input.
 */
export function parseScoreText(text: string): { names: string[]; totals: number[][] } {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  if (lines.length === 0) throw new Error('Teksten er tom')

  const names: string[] = []
  const totals: number[][] = []
  for (const line of lines) {
    const m = line.match(/^([^:]+):(.*)$/)
    if (!m) throw new Error(`Kan ikke læse linjen "${line}". Brug formatet "Navn: 0, -20, 40"`)
    const name = m[1].trim()
    const values = m[2]
      .split(/[,;\s]+/)
      .map((v) => v.trim().replace('−', '-').replace(/\.{2,}|…/g, ''))
      .filter(Boolean)
      .map((v) => {
        const n = Number(v)
        if (!Number.isInteger(n)) throw new Error(`"${v}" hos ${name} er ikke et helt tal`)
        return n
      })
    names.push(name)
    totals.push(values)
  }

  const lengths = new Set(totals.map((t) => t.length))
  if (lengths.size > 1) throw new Error('Spillerne har ikke lige mange runder')
  return { names, totals }
}
