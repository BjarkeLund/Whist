<script lang="ts">
  // Enter a game played on paper: players and seating, then the running totals round by round.
  import { liveQuery } from 'dexie'
  import { db } from '../lib/data/db'
  import { addPlayer, listPlayers } from '../lib/data/players'
  import {
    createSessionWithRounds,
    getRounds,
    getSession,
    replaceSession,
    today,
    type NewRound,
  } from '../lib/data/sessions'
  import { guessSitters, MIN_PLAYERS, nextDealer, runningTotals, sittersFor, sitOutCount } from '../lib/game/rotation'
  import { roundSum } from '../lib/game/scoring'
  import { formatPoints, parseScoreText } from '../lib/game/summary'
  import SeatingTable from '../lib/SeatingTable.svelte'
  import KeypadBar from '../lib/KeypadBar.svelte'
  import { replace } from '../lib/router.svelte'

  let { editId = null }: { editId?: string | null } = $props()

  const MAX_PLAYERS = 8

  const allPlayers = liveQuery(() => listPlayers(db, true))
  let players = $derived($allPlayers ?? [])
  let byId = $derived(new Map(players.map((p) => [p.id, p])))
  /** Players offered for selection: not archived, plus anyone already in this game. */
  let choosable = $derived(players.filter((p) => !p.archived || seating.includes(p.id)))

  /** What is typed in each field, per player. Kept as text so "-" can be typed on its own. */
  type Row = Record<string, string>

  /** A field's whole number, or null if it is empty or not a whole number. */
  function cell(v: string | undefined): number | null {
    const t = (v ?? '').trim().replace('−', '-')
    return /^-?\d+$/.test(t) ? Number(t) : null
  }

  let step: 'setup' | 'grid' = $state('setup')
  let date = $state(today())
  let hostId: string | null = $state(null)
  let seating: string[] = $state([])
  let dealer: string | null = $state(null)
  let rows: Row[] = $state([])

  let newName = $state('')
  let setupError = $state('')
  let pasteText = $state('')
  let pasteError = $state('')
  let pasteUnknown: string[] = $state([])
  let saveError = $state('')
  let saving = $state(false)
  let loadedFor: string | null = null

  // Editing an existing game: load it once.
  $effect(() => {
    if (!editId || loadedFor === editId) return
    loadedFor = editId
    void (async () => {
      const s = await getSession(editId)
      if (!s) return
      const rounds = await getRounds(editId)
      date = s.date
      hostId = s.hostId
      seating = [...s.seating]
      dealer = dealerOf(s.seating, rounds[0]?.sitterIds ?? []) ?? s.seating[0]
      rows = runningTotals(s.seating, rounds.map((r) => r.deltas)).map((t) =>
        Object.fromEntries(s.seating.map((id) => [id, String(t[id])])),
      )
      ensureTrailingRow()
      step = 'grid'
    })()
  })

  // Keep the dealer valid when players change.
  $effect(() => {
    if (!dealer || !seating.includes(dealer)) dealer = seating[0] ?? null
  })

  function togglePlayer(id: string) {
    setupError = ''
    if (seating.includes(id)) seating = seating.filter((p) => p !== id)
    else if (seating.length < MAX_PLAYERS) seating = [...seating, id]
    else setupError = `Højst ${MAX_PLAYERS} spillere`
  }

  async function addNew(e: SubmitEvent) {
    e.preventDefault()
    setupError = ''
    try {
      const p = await addPlayer(newName)
      newName = ''
      if (seating.length < MAX_PLAYERS) seating = [...seating, p.id]
    } catch (err) {
      setupError = (err as Error).message
    }
  }

  function toGrid() {
    if (seating.length < MIN_PLAYERS) return
    ensureTrailingRow()
    step = 'grid'
  }

  function emptyRow(): Row {
    return Object.fromEntries(seating.map((id) => [id, '']))
  }

  // ---- Text paste ----

  async function readText(createMissing = false) {
    pasteError = ''
    pasteUnknown = []
    try {
      const { names, totals } = parseScoreText(pasteText)
      if (names.length < MIN_PLAYERS) throw new Error(`Der skal være mindst ${MIN_PLAYERS} spillere`)
      if (names.length > MAX_PLAYERS) throw new Error(`Højst ${MAX_PLAYERS} spillere`)

      const find = (name: string) =>
        players.find((p) => p.name.toLocaleLowerCase('da') === name.toLocaleLowerCase('da'))
      const unknown = names.filter((n) => !find(n))
      if (unknown.length && !createMissing) {
        pasteUnknown = unknown
        return
      }
      const ids: string[] = []
      for (const name of names) ids.push(find(name)?.id ?? (await addPlayer(name)).id)

      seating = ids
      rows = totals[0].map((_, r) => Object.fromEntries(ids.map((id, i) => [id, String(totals[i][r])])))
      const first = rows[0] ? deltasFor(0) : null
      dealer = (first && dealerOf(ids, guessSitters(ids, first) ?? [])) ?? ids[0]
      pasteText = ''
    } catch (err) {
      pasteError = (err as Error).message
    }
  }

  // ---- Grid calculations ----

  function isComplete(row: Row | undefined): boolean {
    return !!row && seating.every((id) => cell(row[id]) !== null)
  }

  function deltasFor(r: number): Record<string, number> | null {
    const row = rows[r]
    const prev = r === 0 ? null : rows[r - 1]
    if (!isComplete(row) || (prev && !isComplete(prev))) return null
    return Object.fromEntries(seating.map((id) => [id, cell(row[id])! - (prev ? cell(prev[id])! : 0)]))
  }

  /** The player who dealt, given who sat out (works for any number of sitters). */
  function dealerOf(seat: string[], sitters: string[]): string | null {
    if (sitters.length === 0) return null
    return seat.find((d) => {
      const s = sittersFor(seat, d)
      return s.length === sitters.length && s.every((x) => sitters.includes(x))
    }) ?? null
  }

  type RowInfo = {
    deltas: Record<string, number> | null
    sitters: string[]
    /** True when the sitters were read from the points, not just assumed from the rotation. */
    sittersFromPoints: boolean
    sum: number | null
  }

  let rowInfo: RowInfo[] = $derived.by(() => {
    const info: RowInfo[] = []
    let d = dealer ?? seating[0]
    rows.forEach((_, r) => {
      const deltas = deltasFor(r)
      const expected = d ? sittersFor(seating, d) : []
      const guessed = deltas && sitOutCount(seating) > 0 ? guessSitters(seating, deltas) : null
      const sitters = guessed ?? expected
      info.push({ deltas, sitters, sittersFromPoints: !!guessed, sum: deltas ? roundSum(deltas) : null })
      const actualDealer = dealerOf(seating, sitters) ?? d
      if (actualDealer) d = nextDealer(seating, actualDealer)
    })
    return info
  })

  /**
   * Adds a fresh row as soon as the last one is filled in. The players expected to sit out
   * get their previous total filled in (their total does not change while they sit out).
   */
  function ensureTrailingRow() {
    if (rows.length > 0 && !isComplete(rows[rows.length - 1])) return
    rows.push(emptyRow())
    prefillSitters(rows.length - 1)
  }

  function prefillSitters(r: number) {
    const sitters = rowInfo[r]?.sitters ?? []
    for (const id of sitters) {
      if ((rows[r][id] ?? '').trim() === '') rows[r][id] = r === 0 ? '0' : (rows[r - 1][id] ?? '0')
    }
  }

  /** True when nothing has been typed in the row except the pre-filled sit-out fields. */
  function isUntouched(r: number): boolean {
    const sitters = rowInfo[r]?.sitters ?? []
    return seating.every((id) => (rows[r][id] ?? '').trim() === '' || sitters.includes(id))
  }

  /** Rows to save: everything except untouched rows at the end. */
  let filledCount = $derived.by(() => {
    let n = rows.length
    while (n > 0 && isUntouched(n - 1)) n--
    return n
  })
  let allFilledComplete = $derived(rows.slice(0, filledCount).every(isComplete))
  let warnings = $derived(rowInfo.slice(0, filledCount).filter((i) => i.sum !== null && i.sum !== 0).length)

  function addRow() {
    rows.push(emptyRow())
    prefillSitters(rows.length - 1)
  }

  function removeLastRow() {
    if (rows.length > 1) rows.pop()
    else {
      rows = [emptyRow()]
      prefillSitters(0)
    }
  }

  /** Enter (on a hardware keyboard) moves to the next field, skipping pre-filled sit-out fields. */
  function nextField(e: KeyboardEvent) {
    if (e.key !== 'Enter') return
    e.preventDefault()
    const inputs = [...document.querySelectorAll<HTMLInputElement>('.grid input')]
    let i = inputs.indexOf(e.currentTarget as HTMLInputElement) + 1
    while (inputs[i]?.hasAttribute('data-skip')) i++
    inputs[i]?.focus()
  }

  async function save() {
    saveError = ''
    if (filledCount === 0) {
      saveError = 'Indtast mindst én runde'
      return
    }
    if (!allFilledComplete) {
      saveError = 'Udfyld alle felter i runderne, eller fjern de ufærdige'
      return
    }
    saving = true
    try {
      const rounds: NewRound[] = rowInfo.slice(0, filledCount).map((info) => ({
        sitterIds: info.sitters,
        deltas: info.deltas!,
        overridden: false,
      }))
      const meta = { date, hostId, seating: [...seating], source: 'manual' as const }
      if (editId) {
        await replaceSession(editId, meta, rounds)
        replace('historik', editId)
      } else {
        const s = await createSessionWithRounds(meta, rounds)
        replace('historik', s.id)
      }
    } catch (err) {
      saveError = (err as Error).message
      saving = false
    }
  }

  // ---- Photo of the score sheet (only shown while typing, not saved) ----

  let photoUrl: string | null = $state(null)
  let photoZoom = $state(false)
  let photoOpen = $state(true)

  function pickPhoto(e: Event) {
    const file = (e.currentTarget as HTMLInputElement).files?.[0]
    if (!file) return
    if (photoUrl) URL.revokeObjectURL(photoUrl)
    photoUrl = URL.createObjectURL(file)
    photoOpen = true
  }

  $effect(() => () => {
    if (photoUrl) URL.revokeObjectURL(photoUrl)
  })

  const short = (id: string) => byId.get(id)?.name ?? '?'
</script>

{#if step === 'setup'}
  <h1>{editId ? 'Rediger spil' : 'Indtast spil'}</h1>

  <div class="two">
    <label>
      <span class="label">Dato</span>
      <input class="field" type="date" bind:value={date} />
    </label>
    <label>
      <span class="label">Vært</span>
      <select class="field" bind:value={hostId}>
        <option value={null}>Ingen valgt</option>
        {#each choosable as p (p.id)}
          <option value={p.id}>{p.name}</option>
        {/each}
      </select>
    </label>
  </div>

  <section>
    <h2>Spillere <span class="muted count">{seating.length} valgt</span></h2>
    <div class="chips">
      {#each choosable as p (p.id)}
        <button
          type="button"
          class="chip"
          class:on={seating.includes(p.id)}
          aria-pressed={seating.includes(p.id)}
          onclick={() => togglePlayer(p.id)}
        >
          <span class="dot" style:background={p.color}></span>{p.name}
        </button>
      {/each}
    </div>
    <form class="add" onsubmit={addNew}>
      <input class="field" placeholder="Ny spiller" bind:value={newName} autocomplete="off" />
      <button class="btn" type="submit" disabled={!newName.trim()}>Tilføj</button>
    </form>
    {#if setupError}<p class="error">{setupError}</p>{/if}
  </section>

  {#if seating.length > 0}
    <section>
      <h2>Bordet</h2>
      <SeatingTable {players} bind:seating bind:dealer chooseDealer={seating.length > MIN_PLAYERS} />
    </section>
  {/if}

  <button class="btn btn-primary wide" disabled={seating.length < MIN_PLAYERS} onclick={toGrid}>
    {seating.length < MIN_PLAYERS ? `Vælg mindst ${MIN_PLAYERS} spillere` : 'Næste: indtast point'}
  </button>

  {#if !editId}
    <details class="paste" open={!!pasteText || pasteUnknown.length > 0 || !!pasteError}>
      <summary>Har du pointene som tekst?</summary>
      <p class="muted small">Én spiller pr. linje med stillingen efter hver runde, fx <code>Boa: 0, -80, -240</code></p>
      <textarea class="field" rows="6" bind:value={pasteText} placeholder={'Boa: 0, -80, -240\nJake: -20, -20, -180\n…'}
      ></textarea>
      <button class="btn" disabled={!pasteText.trim()} onclick={() => readText()}>Læs tekst</button>
      {#if pasteUnknown.length}
        <p class="small">Ukendte spillere: <strong>{pasteUnknown.join(', ')}</strong></p>
        <button class="btn" onclick={() => readText(true)}>Opret dem og fortsæt</button>
      {/if}
      {#if pasteError}<p class="error">{pasteError}</p>{/if}
    </details>
  {/if}
{:else}
  <div class="grid-head">
    <button class="back" onclick={() => (step = 'setup')}>‹ Spillere og bord</button>
    <label class="btn small-btn">
      {photoUrl ? 'Skift foto' : 'Foto af pointtavle'}
      <input type="file" accept="image/*" onchange={pickPhoto} hidden />
    </label>
  </div>

  {#if photoUrl}
    <div class="photo card">
      <button class="photo-toggle muted" onclick={() => (photoOpen = !photoOpen)}>
        {photoOpen ? 'Skjul foto ▴' : 'Vis foto ▾'}
      </button>
      {#if photoOpen}
        <div class="photo-scroll">
          <button class="photo-img" onclick={() => (photoZoom = !photoZoom)} aria-label="Zoom">
            <img src={photoUrl} alt="Pointtavle" class:zoom={photoZoom} />
          </button>
        </div>
      {/if}
    </div>
  {/if}

  <p class="muted small">Skriv stillingen efter hver runde, som den står på papiret.</p>

  <div class="grid-scroll">
    <table class="grid">
      <thead>
        <tr>
          <th class="num">#</th>
          {#each seating as id (id)}
            <th><span class="dot" style:background={byId.get(id)?.color}></span>{short(id)}</th>
          {/each}
        </tr>
      </thead>
      <tbody>
        {#each rows as row, r}
          {@const info = rowInfo[r]}
          <tr class:warn={info?.sum !== null && info?.sum !== 0}>
            <td class="num">{r + 1}</td>
            {#each seating as id (id)}
              {@const sits = info?.sitters.includes(id)}
              <td class:sits>
                <input
                  type="text"
                  inputmode="numeric"
                  autocomplete="off"
                  data-keypad
                  data-skip={sits ? '' : undefined}
                  enterkeyhint="next"
                  bind:value={row[id]}
                  onkeydown={nextField}
                  oninput={ensureTrailingRow}
                  aria-label="{short(id)}, runde {r + 1}"
                />
                <span class="delta">
                  {#if sits}sidder over{:else if info?.deltas}{formatPoints(info.deltas[id])}{:else}&nbsp;{/if}
                </span>
              </td>
            {/each}
          </tr>
          {#if info?.sum !== null && info?.sum !== 0}
            <tr class="note-row">
              <td></td>
              <td colspan={seating.length}>
                Summen er {formatPoints(info.sum)}. Det er kun i orden, hvis en selvmakker eller sol tabte.
              </td>
            </tr>
          {/if}
        {/each}
      </tbody>
    </table>
  </div>

  <div class="row-buttons">
    <button class="btn" onclick={addRow}>+ Runde</button>
    <button class="btn" onclick={removeLastRow}>Fjern sidste runde</button>
  </div>

  <div class="save">
    <p class="muted small">
      {filledCount} {filledCount === 1 ? 'runde' : 'runder'}{#if warnings}
        · <span class="warn-text">{warnings} med sum forskellig fra 0</span>{/if}
    </p>
    <button class="btn btn-primary wide" onclick={save} disabled={saving}>{editId ? 'Gem ændringer' : 'Gem spil'}</button>
    {#if saveError}<p class="error">{saveError}</p>{/if}
  </div>
  <KeypadBar />
{/if}

<style>
  section {
    margin: 24px 0;
  }
  .two {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }
  label {
    display: grid;
    gap: 4px;
  }
  .label {
    font-size: 0.85rem;
    color: var(--muted);
  }
  .count {
    font-weight: 400;
    font-size: 0.85rem;
    margin-left: 6px;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 12px;
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 8px 12px;
    border-radius: 999px;
    border: 1px solid var(--border);
    background: var(--surface);
    cursor: pointer;
  }
  .chip.on {
    border-color: var(--accent);
    background: color-mix(in srgb, var(--accent) 12%, var(--surface));
    font-weight: 600;
  }
  .add {
    display: flex;
    gap: 8px;
  }
  .wide {
    width: 100%;
    padding: 14px;
  }
  .paste {
    margin-top: 28px;
    display: grid;
    gap: 8px;
  }
  .paste summary {
    cursor: pointer;
    font-weight: 600;
    margin-bottom: 8px;
  }
  .paste textarea {
    resize: vertical;
    margin-bottom: 8px;
    font-family: ui-monospace, Menlo, monospace;
    font-size: 14px;
  }
  .small {
    font-size: 0.85rem;
  }
  code {
    background: var(--surface-2);
    padding: 1px 4px;
    border-radius: 4px;
  }

  .grid-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 8px;
  }
  .back {
    background: none;
    border: 0;
    color: var(--accent);
    font-weight: 600;
    padding: 6px 0;
    cursor: pointer;
  }
  .small-btn {
    padding: 7px 12px;
    font-size: 0.85rem;
    display: inline-flex;
  }
  .photo {
    position: sticky;
    top: 54px;
    z-index: 5;
    margin-bottom: 10px;
    overflow: hidden;
  }
  .photo-toggle {
    width: 100%;
    background: none;
    border: 0;
    padding: 8px;
    font-size: 0.85rem;
    cursor: pointer;
  }
  .photo-scroll {
    max-height: 34vh;
    overflow: auto;
  }
  .photo-img {
    display: block;
    padding: 0;
    border: 0;
    background: none;
  }
  .photo img {
    display: block;
    width: 100%;
  }
  .photo img.zoom {
    width: 220%;
    max-width: none;
  }

  .grid-scroll {
    overflow-x: auto;
    margin: 0 -16px;
    padding: 0 16px;
  }
  .grid {
    border-collapse: collapse;
    width: 100%;
    font-variant-numeric: tabular-nums;
  }
  .grid th {
    font-size: 0.8rem;
    font-weight: 600;
    padding: 6px 2px;
    white-space: nowrap;
    text-align: center;
    max-width: 70px;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .grid th .dot {
    width: 8px;
    height: 8px;
    margin-right: 4px;
  }
  .grid td {
    padding: 3px 2px;
    text-align: center;
    vertical-align: top;
  }
  .grid .num {
    width: 24px;
    color: var(--muted);
    font-size: 0.8rem;
    padding-top: 12px;
  }
  .grid input {
    width: 100%;
    min-width: 52px;
    padding: 8px 2px;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--surface);
    color: var(--text);
    text-align: center;
    font: inherit;
    font-size: 16px;
    -moz-appearance: textfield;
    appearance: textfield;
  }
  .grid input::-webkit-outer-spin-button,
  .grid input::-webkit-inner-spin-button {
    -webkit-appearance: none;
    margin: 0;
  }
  .grid input:focus {
    outline: 2px solid var(--accent);
    outline-offset: -1px;
  }
  .grid td.sits input {
    background: var(--surface-2);
    color: var(--muted);
  }
  .delta {
    display: block;
    font-size: 0.7rem;
    color: var(--muted);
    min-height: 1em;
    white-space: nowrap;
  }
  tr.warn input {
    border-color: var(--neg);
  }
  .note-row td {
    font-size: 0.75rem;
    color: var(--neg);
    text-align: left;
    padding: 0 2px 6px;
  }
  .row-buttons {
    display: flex;
    gap: 8px;
    margin: 12px 0 20px;
  }
  .warn-text {
    color: var(--neg);
  }
  .save {
    display: grid;
    gap: 6px;
  }
</style>
