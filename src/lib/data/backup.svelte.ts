// Full backups and the reminder to take them. Remembers on this device when the last backup was made.

import { exportData, exportFileName, shareOrDownload } from './transfer'
import { snoozeUntil, type BackupState } from './backupRules'

const LAST_KEY = 'whist-last-backup'
const SNOOZE_KEY = 'whist-backup-snooze'

function read(key: string): number | null {
  const n = Number(localStorage.getItem(key))
  return Number.isFinite(n) && n > 0 ? n : null
}

export const backup: BackupState = $state({ lastAt: read(LAST_KEY), snoozeUntil: read(SNOOZE_KEY) })

/** Export everything through the share sheet (or as a download). Returns false if cancelled. */
export async function backupAll(): Promise<boolean> {
  const outcome = await shareOrDownload(await exportData(), exportFileName('backup'))
  if (outcome === 'cancelled') return false
  backup.lastAt = Date.now()
  backup.snoozeUntil = null
  localStorage.setItem(LAST_KEY, String(backup.lastAt))
  localStorage.removeItem(SNOOZE_KEY)
  return true
}

export function snoozeReminder() {
  backup.snoozeUntil = snoozeUntil(Date.now())
  localStorage.setItem(SNOOZE_KEY, String(backup.snoozeUntil))
}
