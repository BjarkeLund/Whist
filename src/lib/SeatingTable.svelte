<script lang="ts">
  // Players around a round table. Drag a player onto another seat to swap places.
  // Tap a player to choose who deals (sits out) first. Order of play is clockwise.
  import type { Player } from './data/db'

  let {
    players,
    seating = $bindable(),
    dealer = $bindable(null),
    chooseDealer = true,
  }: {
    players: Player[]
    seating: string[]
    dealer?: string | null
    chooseDealer?: boolean
  } = $props()

  const byId = $derived(new Map(players.map((p) => [p.id, p])))
  const n = $derived(seating.length)

  /** Seat centre in % of the table box; seat 0 at the top, then clockwise. */
  function seatPos(i: number, count: number) {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / count
    return { x: 50 + 39 * Math.cos(angle), y: 50 + 39 * Math.sin(angle) }
  }

  let box: HTMLDivElement | undefined = $state()
  let dragIndex: number | null = $state(null)
  let dragging = $state(false)
  let dragPos = $state({ x: 0, y: 0 })
  let target: number | null = $state(null)
  let start = { x: 0, y: 0 }

  function local(e: PointerEvent) {
    const r = box!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 }
  }

  function nearestSeat(p: { x: number; y: number }): number {
    let best = 0
    let bestDist = Infinity
    for (let i = 0; i < n; i++) {
      const s = seatPos(i, n)
      const d = (s.x - p.x) ** 2 + (s.y - p.y) ** 2
      if (d < bestDist) {
        bestDist = d
        best = i
      }
    }
    return best
  }

  function down(e: PointerEvent, i: number) {
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    dragIndex = i
    dragging = false
    start = { x: e.clientX, y: e.clientY }
    dragPos = local(e)
  }

  function move(e: PointerEvent) {
    if (dragIndex === null) return
    if (!dragging && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 6) dragging = true
    if (dragging) {
      dragPos = local(e)
      target = nearestSeat(dragPos)
    }
  }

  function up() {
    if (dragIndex === null) return
    if (dragging && target !== null && target !== dragIndex) {
      const next = [...seating]
      ;[next[dragIndex], next[target]] = [next[target], next[dragIndex]]
      seating = next
    } else if (!dragging && chooseDealer) {
      dealer = seating[dragIndex]
    }
    dragIndex = null
    dragging = false
    target = null
  }
</script>

<div class="table-wrap">
  <div class="table" bind:this={box}>
    <div class="felt">
      <span class="dir" aria-hidden="true">↻</span>
      <span class="hint">
        Træk for at bytte plads{#if chooseDealer}<br />Tryk for at vælge giver{/if}
      </span>
    </div>

    {#each seating as id, i (id)}
      {@const p = byId.get(id)}
      {@const pos = dragging && dragIndex === i ? dragPos : seatPos(i, n)}
      <button
        type="button"
        class="seat"
        class:dragging={dragging && dragIndex === i}
        class:target={dragging && target === i && dragIndex !== i}
        class:dealer={chooseDealer && dealer === id}
        style:left="{pos.x}%"
        style:top="{pos.y}%"
        onpointerdown={(e) => down(e, i)}
        onpointermove={move}
        onpointerup={up}
        onpointercancel={up}
        aria-label="{p?.name ?? '?'}, plads {i + 1}{dealer === id ? ', giver' : ''}"
      >
        <span class="dot" style:background={p?.color}></span>
        <span class="name">{p?.name ?? '?'}</span>
        {#if chooseDealer && dealer === id}<span class="badge">Giver</span>{/if}
      </button>
    {/each}
  </div>
  {#if chooseDealer && n > 4}
    <p class="muted note">Giveren sidder over i første runde. Derefter går det med uret.</p>
  {/if}
</div>

<style>
  .table-wrap {
    display: grid;
    justify-items: center;
  }
  .table {
    position: relative;
    width: 100%;
    max-width: 340px;
    aspect-ratio: 1;
    user-select: none;
    -webkit-user-select: none;
  }
  .felt {
    position: absolute;
    inset: 22%;
    border-radius: 50%;
    background: var(--surface-2);
    border: 1px solid var(--border);
    display: grid;
    place-content: center;
    text-align: center;
    gap: 4px;
    padding: 12px;
  }
  .dir {
    font-size: 1.6rem;
    color: var(--muted);
    line-height: 1;
  }
  .hint {
    font-size: 0.72rem;
    color: var(--muted);
    line-height: 1.35;
  }
  .seat {
    position: absolute;
    transform: translate(-50%, -50%);
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 8px 12px;
    border-radius: 999px;
    background: var(--surface);
    border: 1px solid var(--border);
    box-shadow: 0 1px 3px rgb(0 0 0 / 0.08);
    font-weight: 600;
    font-size: 0.9rem;
    cursor: grab;
    touch-action: none;
    white-space: nowrap;
    transition:
      left 0.18s ease,
      top 0.18s ease,
      box-shadow 0.15s;
  }
  .seat.dragging {
    transition: none;
    z-index: 2;
    cursor: grabbing;
    box-shadow: 0 6px 18px rgb(0 0 0 / 0.2);
  }
  .seat.target {
    outline: 2px dashed var(--accent);
    outline-offset: 3px;
  }
  .seat.dealer {
    border-color: var(--accent);
  }
  .badge {
    font-size: 0.65rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--accent-text);
    background: var(--accent);
    border-radius: 999px;
    padding: 2px 6px;
  }
  .note {
    font-size: 0.85rem;
    text-align: center;
    margin: 8px 0 0;
  }
</style>
