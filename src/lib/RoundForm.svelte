<script lang="ts">
  // Enter one live round: who called, what, with whom, and how many stik. Shows the points before saving.
  import { untrack } from 'svelte'
  import type { Player, RoundCall } from './data/db'
  import { baseValue, SOL_LABEL, SOL_MAX_STIK, SOL_TYPES, type Call, type SolCallType } from './game/calls'
  import { scoreLiveRound } from './game/live'
  import { activePlayers } from './game/rotation'
  import { roundSum } from './game/scoring'
  import { formatPoints } from './game/summary'
  import KeypadBar from './KeypadBar.svelte'

  export type RoundFormResult = { call: RoundCall; deltas: Record<string, number>; overridden: boolean }

  let {
    players,
    seating,
    sitters,
    initial = null,
    saveLabel = 'Gem runde',
    onsave,
    oncancel,
  }: {
    players: Map<string, Player>
    seating: string[]
    sitters: string[]
    initial?: (RoundCall & { deltas?: Record<string, number>; overridden?: boolean }) | null
    saveLabel?: string
    onsave: (r: RoundFormResult) => void | Promise<void>
    oncancel?: () => void
  } = $props()

  type Mode = 'almindelige' | 'halve' | 'gode' | 'vip' | 'sol'
  const MODES: { value: Mode; label: string }[] = [
    { value: 'almindelige', label: 'Alm.' },
    { value: 'halve', label: 'Halve' },
    { value: 'gode', label: 'Gode' },
    { value: 'vip', label: 'Vip' },
    { value: 'sol', label: 'Sol' },
  ]
  const LEVELS = [7, 8, 9, 10, 11, 12, 13]
  const STIK = Array.from({ length: 14 }, (_, i) => i)

  // The form starts from `initial` once; the parent re-creates the form for a different round.
  const init = untrack(() => initial)
  let caller: string | null = $state(init?.callerId ?? null)
  let mode: Mode | null = $state(init ? (init.call.kind === 'sol' ? 'sol' : init.call.type) : null)
  let level: number | null = $state(init?.call.kind === 'trump' ? init.call.level : null)
  let vipFlips = $state(init?.call.kind === 'trump' ? (init.call.vipFlips ?? 1) : 1)
  let solType: SolCallType | null = $state(init?.call.kind === 'sol' ? init.call.type : null)
  /** A player id, 'self' for selvmakker, or null when not chosen yet. */
  let partner: string | null = $state(init ? (init.partnerId ?? 'self') : null)
  let stik: number | null = $state(init?.stik ?? null)
  let overrideOn = $state(init?.overridden ?? false)
  let overrideVals: Record<string, string> = $state(
    Object.fromEntries(Object.entries(init?.deltas ?? {}).map(([k, v]) => [k, String(v)])),
  )
  let saving = $state(false)
  let error = $state('')

  let active = $derived(activePlayers(seating, sitters))
  let isSol = $derived(mode === 'sol')
  const name = (id: string) => players.get(id)?.name ?? '?'

  let call: Call | null = $derived.by(() => {
    if (mode === 'sol') return solType ? { kind: 'sol', type: solType } : null
    if (mode && level) return { kind: 'trump', type: mode, level, ...(mode === 'vip' ? { vipFlips } : {}) }
    return null
  })

  // A caller cannot be their own partner; Sol has no partner.
  $effect(() => {
    if (partner && partner !== 'self' && partner === caller) partner = null
  })

  let partnerId = $derived(isSol || partner === 'self' ? null : partner)
  let ready = $derived(!!caller && !!call && (isSol || partner !== null) && stik !== null)

  let result = $derived.by(() => {
    if (!ready) return null
    try {
      return scoreLiveRound({ seating, sitters, caller: caller!, partner: partnerId, call: call!, stik: stik! })
    } catch {
      return null
    }
  })

  /** Whether `n` stik wins the current call (for colouring the stik buttons). */
  function wins(n: number): boolean | null {
    if (!call) return null
    if (call.kind === 'sol') return n <= SOL_MAX_STIK[call.type]
    return n >= call.level
  }

  function outcomeText(): string {
    if (!result || !call || stik === null) return ''
    if (call.kind === 'sol') {
      const over = stik - SOL_MAX_STIK[call.type]
      return result.won ? 'Vundet' : `Tabt med ${over} stik for mange`
    }
    const diff = stik - call.level
    if (diff === 0) return 'Vundet præcis'
    return diff > 0 ? `Vundet med ${diff} over` : `Tabt med ${-diff} under`
  }

  function overrideDeltas(): Record<string, number> | null {
    const out: Record<string, number> = {}
    for (const p of seating) {
      if (sitters.includes(p)) {
        out[p] = 0
        continue
      }
      const t = (overrideVals[p] ?? '').trim().replace('−', '-')
      if (!/^-?\d+$/.test(t)) return null
      out[p] = Number(t)
    }
    return out
  }

  function startOverride() {
    overrideOn = true
    if (result) overrideVals = Object.fromEntries(active.map((p) => [p, String(result!.deltas[p])]))
  }

  async function save() {
    error = ''
    if (!ready || !caller || !call || stik === null) return
    let deltas: Record<string, number>
    if (overrideOn) {
      const d = overrideDeltas()
      if (!d) {
        error = 'Skriv et helt tal for hver spiller'
        return
      }
      deltas = d
    } else {
      if (!result) {
        error = 'Runden kan ikke beregnes'
        return
      }
      deltas = result.deltas
    }
    saving = true
    try {
      await onsave({ call: { callerId: caller, partnerId, call, stik }, deltas, overridden: overrideOn })
    } catch (err) {
      error = (err as Error).message
      saving = false
    }
  }

  let shownDeltas = $derived(overrideOn ? overrideDeltas() : (result?.deltas ?? null))
  let sum = $derived(shownDeltas ? roundSum(shownDeltas) : null)
</script>

<div class="form">
  <div class="step">
    <h3>Melder</h3>
    <div class="options">
      {#each active as p (p)}
        <button type="button" class="opt" class:on={caller === p} onclick={() => (caller = p)}>
          <span class="dot" style:background={players.get(p)?.color}></span>{name(p)}
        </button>
      {/each}
    </div>
  </div>

  <div class="step" class:dim={!caller}>
    <h3>Melding</h3>
    <div class="seg">
      {#each MODES as m (m.value)}
        <button type="button" class:on={mode === m.value} onclick={() => (mode = m.value)}>{m.label}</button>
      {/each}
    </div>
    {#if mode && !isSol}
      <div class="levels">
        {#each LEVELS as l (l)}
          <button type="button" class="num" class:on={level === l} onclick={() => (level = l)}>{l}</button>
        {/each}
      </div>
      {#if mode === 'vip'}
        <div class="sub">
          <span class="muted small">Vendte kort</span>
          <div class="seg small-seg">
            {#each [1, 2, 3] as f (f)}
              <button type="button" class:on={vipFlips === f} onclick={() => (vipFlips = f)}>{f}</button>
            {/each}
          </div>
        </div>
      {/if}
    {:else if isSol}
      <div class="sols">
        {#each SOL_TYPES as t (t)}
          <button type="button" class="opt" class:on={solType === t} onclick={() => (solType = t)}>
            {SOL_LABEL[t]} <span class="muted">{baseValue({ kind: 'sol', type: t })}</span>
          </button>
        {/each}
      </div>
    {/if}
    {#if call}
      <p class="muted small">Værdi: {baseValue(call)} point pr. stik{call.kind === 'sol' ? '' : ' (over/under)'}</p>
    {/if}
  </div>

  {#if !isSol}
    <div class="step" class:dim={!call}>
      <h3>Makker</h3>
      <div class="options">
        {#each active.filter((p) => p !== caller) as p (p)}
          <button type="button" class="opt" class:on={partner === p} onclick={() => (partner = p)}>
            <span class="dot" style:background={players.get(p)?.color}></span>{name(p)}
          </button>
        {/each}
        <button type="button" class="opt" class:on={partner === 'self'} onclick={() => (partner = 'self')}>Selvmakker</button>
      </div>
    </div>
  {/if}

  <div class="step" class:dim={!call || (!isSol && partner === null)}>
    <h3>
      {#if isSol}Stik taget af melder{:else if partner === 'self'}Stik taget af melder{:else}Stik taget af melder og makker{/if}
    </h3>
    <div class="stik">
      {#each STIK as n (n)}
        {@const w = wins(n)}
        <button type="button" class="num" class:on={stik === n} class:win={w === true} class:lose={w === false} onclick={() => (stik = n)}
          >{n}</button
        >
      {/each}
    </div>
  </div>

  {#if ready}
    <div class="preview">
      <div class="preview-head">
        <strong>{outcomeText()}</strong>
        {#if !overrideOn}
          <button type="button" class="link" onclick={startOverride}>Ret point</button>
        {:else}
          <button type="button" class="link" onclick={() => (overrideOn = false)}>Brug beregning</button>
        {/if}
      </div>
      <ul>
        {#each active as p (p)}
          <li>
            <span class="dot" style:background={players.get(p)?.color}></span>
            <span class="pname">{name(p)}</span>
            {#if overrideOn}
              <input class="field ovr" type="text" inputmode="numeric" data-keypad bind:value={overrideVals[p]} aria-label="Point til {name(p)}" />
            {:else}
              <span class="pts">{formatPoints(result?.deltas[p] ?? 0)}</span>
            {/if}
          </li>
        {/each}
      </ul>
      {#if sum !== null && sum !== 0}
        <p class="muted small">Summen er {formatPoints(sum)} (normalt ved tabt selvmakker eller sol).</p>
      {/if}
    </div>
  {/if}

  {#if error}<p class="error">{error}</p>{/if}

  <div class="actions">
    {#if oncancel}<button type="button" class="btn" onclick={oncancel}>Annullér</button>{/if}
    <button type="button" class="btn btn-primary grow" disabled={!ready || saving} onclick={save}>{saveLabel}</button>
  </div>
</div>

{#if overrideOn}<KeypadBar />{/if}

<style>
  .form {
    display: grid;
    gap: 16px;
  }
  h3 {
    font-size: 0.8rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--muted);
    margin: 0 0 8px;
  }
  .step.dim {
    opacity: 0.45;
  }
  .options,
  .sols {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .opt {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 9px 12px;
    border-radius: 10px;
    border: 1px solid var(--border);
    background: var(--surface);
    cursor: pointer;
    font-weight: 500;
  }
  .on {
    border-color: var(--accent) !important;
    background: var(--accent) !important;
    color: var(--accent-text) !important;
  }
  .on .muted {
    color: inherit;
    opacity: 0.8;
  }
  .seg {
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    gap: 4px;
  }
  .small-seg {
    grid-template-columns: repeat(3, 44px);
  }
  .seg button,
  .num {
    padding: 10px 0;
    border-radius: 10px;
    border: 1px solid var(--border);
    background: var(--surface);
    cursor: pointer;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  .levels {
    display: grid;
    grid-template-columns: repeat(7, 1fr);
    gap: 4px;
    margin-top: 8px;
  }
  .stik {
    display: grid;
    grid-template-columns: repeat(7, 1fr);
    gap: 4px;
  }
  .num.win {
    border-color: color-mix(in srgb, var(--pos) 45%, var(--border));
  }
  .num.lose {
    color: var(--muted);
  }
  .sub {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-top: 8px;
  }
  .small {
    font-size: 0.8rem;
    margin: 6px 0 0;
  }
  .preview {
    background: var(--surface-2);
    border-radius: 12px;
    padding: 12px;
  }
  .preview-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 6px;
  }
  .preview ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 4px;
  }
  .preview li {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 30px;
  }
  .pname {
    flex: 1;
  }
  .pts {
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
  .ovr {
    width: 90px;
    padding: 6px 8px;
    text-align: right;
  }
  .link {
    background: none;
    border: 0;
    color: var(--accent);
    font-weight: 600;
    cursor: pointer;
    padding: 4px 0;
  }
  .actions {
    display: flex;
    gap: 8px;
  }
  .grow {
    flex: 1;
    padding: 14px;
  }
</style>
