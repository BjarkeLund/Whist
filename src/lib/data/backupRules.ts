// When to remind about taking a backup. Kept pure so it can be tested.

const DAY = 24 * 60 * 60 * 1000

export type BackupState = {
  /** When the last full backup was exported (ms), or null if never. */
  lastAt: number | null
  /** Reminder hidden until this time (ms), or null. */
  snoozeUntil: number | null
}

/** Finished games added or changed since the last backup. */
export function gamesSinceBackup(
  sessions: { status: string; updatedAt: number }[],
  lastAt: number | null,
): number {
  return sessions.filter((s) => s.status === 'finished' && (lastAt === null || s.updatedAt > lastAt)).length
}

/**
 * Remind when something is not backed up and either there has never been a backup,
 * 3 or more games are waiting, or the last backup is more than 14 days old.
 */
export function needsReminder(state: BackupState, unsaved: number, now: number): boolean {
  if (unsaved === 0) return false
  if (state.snoozeUntil !== null && now < state.snoozeUntil) return false
  if (state.lastAt === null) return true
  return unsaved >= 3 || now - state.lastAt >= 14 * DAY
}

export const SNOOZE_DAYS = 7
export const snoozeUntil = (now: number) => now + SNOOZE_DAYS * DAY
