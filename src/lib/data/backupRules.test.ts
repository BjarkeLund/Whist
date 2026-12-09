import { describe, expect, it } from 'vitest'
import { gamesSinceBackup, needsReminder, snoozeUntil } from './backupRules'

const DAY = 24 * 60 * 60 * 1000
const now = 100 * DAY

describe('gamesSinceBackup', () => {
  const sessions = [
    { status: 'finished', updatedAt: 10 },
    { status: 'finished', updatedAt: 30 },
    { status: 'live', updatedAt: 40 },
  ]
  it('counts finished games changed after the backup', () => {
    expect(gamesSinceBackup(sessions, null)).toBe(2)
    expect(gamesSinceBackup(sessions, 20)).toBe(1)
    expect(gamesSinceBackup(sessions, 50)).toBe(0)
  })
})

describe('needsReminder', () => {
  it('stays quiet when everything is backed up', () => {
    expect(needsReminder({ lastAt: null, snoozeUntil: null }, 0, now)).toBe(false)
  })
  it('reminds after the first game when there has never been a backup', () => {
    expect(needsReminder({ lastAt: null, snoozeUntil: null }, 1, now)).toBe(true)
  })
  it('waits for 3 games or 14 days after a backup', () => {
    const recent = { lastAt: now - 2 * DAY, snoozeUntil: null }
    expect(needsReminder(recent, 2, now)).toBe(false)
    expect(needsReminder(recent, 3, now)).toBe(true)
    expect(needsReminder({ lastAt: now - 14 * DAY, snoozeUntil: null }, 1, now)).toBe(true)
  })
  it('respects "later" for a week', () => {
    const snoozed = { lastAt: null, snoozeUntil: snoozeUntil(now) }
    expect(needsReminder(snoozed, 5, now + 6 * DAY)).toBe(false)
    expect(needsReminder(snoozed, 5, now + 7 * DAY)).toBe(true)
  })
})
