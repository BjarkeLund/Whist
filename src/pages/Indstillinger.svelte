<script lang="ts">
  import { liveQuery } from 'dexie'
  import { db } from '../lib/data/db'
  import { importData, parseExport } from '../lib/data/transfer'
  import { backup, backupAll } from '../lib/data/backup.svelte'
  import { gamesSinceBackup } from '../lib/data/backupRules'
  import ThemePicker from '../lib/ThemePicker.svelte'

  const counts = liveQuery(async () => {
    const sessions = await db.sessions.toArray()
    return { players: await db.players.count(), sessions: sessions.length, all: sessions }
  })
  let unsaved = $derived($counts ? gamesSinceBackup($counts.all, backup.lastAt) : 0)

  const formatWhen = (ms: number) =>
    new Date(ms).toLocaleDateString('da-DK', { day: 'numeric', month: 'long', year: 'numeric' })

  let persisted: boolean | null = $state(null)
  $effect(() => {
    navigator.storage?.persisted?.().then((p) => (persisted = p)).catch(() => {})
  })

  let message = $state('')
  let error = $state('')
  let busy = $state(false)
  let fileInput: HTMLInputElement | undefined = $state()

  async function exportAll() {
    message = ''
    error = ''
    busy = true
    try {
      if (await backupAll()) message = 'Backup-filen er klar. Gem den i Filer eller iCloud.'
    } catch (err) {
      error = `Eksport fejlede: ${(err as Error).message}`
    } finally {
      busy = false
    }
  }

  async function importFile(e: Event) {
    const input = e.currentTarget as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    message = ''
    error = ''
    busy = true
    try {
      let json: unknown
      try {
        json = JSON.parse(await file.text())
      } catch {
        throw new Error('Filen kunne ikke læses som JSON')
      }
      const r = await importData(parseExport(json))
      const parts = [`${r.sessionsAdded} spil tilføjet`]
      if (r.sessionsSkipped) parts.push(`${r.sessionsSkipped} fandtes allerede`)
      if (r.playersAdded) parts.push(`${r.playersAdded} nye spillere`)
      message = parts.join(', ') + '.'
    } catch (err) {
      error = (err as Error).message
    } finally {
      busy = false
    }
  }
</script>

<h1>Indstillinger</h1>

<ThemePicker />

<section>
  <h2>Data</h2>
  <p class="muted info">
    {#if $counts}{$counts.players} spillere og {$counts.sessions} spil gemt på denne telefon.{/if}
    {#if persisted === true}Telefonen sletter dem ikke automatisk.{/if}
  </p>

  <p class="status" class:warn={unsaved > 0}>
    {#if backup.lastAt}
      Seneste backup: {formatWhen(backup.lastAt)}.
    {:else}
      Der er ikke taget en backup endnu.
    {/if}
    {#if unsaved > 0}
      {unsaved} spil er ikke med i en backup.
    {:else if backup.lastAt}
      Alt er med.
    {/if}
  </p>

  <div class="buttons">
    <button class="btn" onclick={exportAll} disabled={busy}>Eksportér alle data</button>
    <button class="btn" onclick={() => fileInput?.click()} disabled={busy}>Importér fra fil</button>
    <input bind:this={fileInput} type="file" accept=".json,application/json" onchange={importFile} hidden />
  </div>

  {#if message}<p class="ok">{message}</p>{/if}
  {#if error}<p class="error">{error}</p>{/if}

  <p class="muted hint">
    Eksportér en gang imellem og gem filen i Filer eller iCloud. Hvis appen slettes fra hjemmeskærmen, forsvinder
    dataene. Spil, der allerede findes, springes over ved import.
  </p>
</section>

<p class="muted version">
  Version {new Date(__BUILD_TIME__).toLocaleString('da-DK', { dateStyle: 'medium', timeStyle: 'short' })} · {__COMMIT__}
</p>

<style>
  section {
    margin-top: 28px;
  }
  .info {
    margin: 0 0 12px;
    line-height: 1.5;
  }
  .buttons {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  .status {
    margin: 0 0 12px;
    padding: 10px 12px;
    border-radius: 10px;
    background: var(--surface-2);
    font-size: 0.9rem;
    line-height: 1.45;
  }
  .status.warn {
    border-left: 3px solid var(--neg);
  }
  .version {
    margin-top: 36px;
    font-size: 0.78rem;
    text-align: center;
  }
  .ok {
    color: var(--pos);
  }
  .hint {
    font-size: 0.85rem;
    line-height: 1.5;
  }
</style>
