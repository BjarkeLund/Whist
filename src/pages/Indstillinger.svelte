<script lang="ts">
  import { liveQuery } from 'dexie'
  import { db } from '../lib/data/db'
  import { exportData, exportFileName, importData, parseExport, shareOrDownload } from '../lib/data/transfer'
  import ThemePicker from '../lib/ThemePicker.svelte'

  const counts = liveQuery(async () => ({
    players: await db.players.count(),
    sessions: await db.sessions.count(),
  }))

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
      const outcome = await shareOrDownload(await exportData(), exportFileName('backup'))
      if (outcome !== 'cancelled') message = 'Backup-filen er klar.'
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
  .ok {
    color: var(--pos);
  }
  .hint {
    font-size: 0.85rem;
    line-height: 1.5;
  }
</style>
