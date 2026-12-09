<script lang="ts">
  // A small bar that sits on top of the phone's number keypad while a number field is focused.
  // The iPhone keypad has no minus key and no "next" key, so this bar adds them.
  // Fields opt in with the attribute data-keypad.

  let focused: HTMLInputElement | null = $state(null)
  let top = $state(0)
  let bar: HTMLDivElement | undefined = $state()

  function fields(): HTMLInputElement[] {
    return [...document.querySelectorAll<HTMLInputElement>('input[data-keypad]')]
  }

  function place() {
    const vv = window.visualViewport
    const h = bar?.offsetHeight ?? 44
    top = vv ? vv.offsetTop + vv.height - h : window.innerHeight - h
  }

  $effect(() => {
    const onIn = (e: FocusEvent) => {
      const t = e.target
      if (t instanceof HTMLInputElement && t.hasAttribute('data-keypad')) {
        focused = t
        requestAnimationFrame(place)
      }
    }
    const onOut = (e: FocusEvent) => {
      // Moving to another keypad field keeps the bar; anything else hides it.
      const next = e.relatedTarget
      if (!(next instanceof HTMLInputElement && next.hasAttribute('data-keypad'))) focused = null
    }
    document.addEventListener('focusin', onIn)
    document.addEventListener('focusout', onOut)
    const vv = window.visualViewport
    vv?.addEventListener('resize', place)
    vv?.addEventListener('scroll', place)
    window.addEventListener('resize', place)
    return () => {
      document.removeEventListener('focusin', onIn)
      document.removeEventListener('focusout', onOut)
      vv?.removeEventListener('resize', place)
      vv?.removeEventListener('scroll', place)
      window.removeEventListener('resize', place)
    }
  })

  function flipSign() {
    if (!focused) return
    const v = focused.value.trim().replace('−', '-')
    focused.value = v.startsWith('-') ? v.slice(1) : `-${v}`
    focused.dispatchEvent(new Event('input', { bubbles: true }))
  }

  /** Moves to the previous/next field, skipping fields marked data-skip (e.g. pre-filled sit-out fields). */
  function move(step: 1 | -1) {
    if (!focused) return
    const all = fields()
    let i = all.indexOf(focused) + step
    while (all[i]?.hasAttribute('data-skip')) i += step
    const next = all[i]
    if (next) {
      next.focus()
      next.select()
    }
  }

  function done() {
    focused?.blur()
    focused = null
  }

  /** Keep focus in the field when a bar button is pressed. */
  const keep = (e: Event) => e.preventDefault()
</script>

{#if focused}
  <div class="bar" bind:this={bar} style:top="{top}px">
    <button type="button" class="sign" onpointerdown={keep} onmousedown={keep} onclick={flipSign}>+ / −</button>
    <span class="spacer"></span>
    <button type="button" aria-label="Forrige felt" onpointerdown={keep} onmousedown={keep} onclick={() => move(-1)}>‹</button>
    <button type="button" aria-label="Næste felt" onpointerdown={keep} onmousedown={keep} onclick={() => move(1)}>›</button>
    <button type="button" class="done" onpointerdown={keep} onmousedown={keep} onclick={done}>Færdig</button>
  </div>
{/if}

<style>
  .bar {
    position: fixed;
    left: 0;
    right: 0;
    z-index: 50;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 5px 8px;
    background: var(--surface-2);
    border-top: 1px solid var(--border);
  }
  .bar button {
    min-width: 44px;
    height: 34px;
    border-radius: 8px;
    border: 1px solid var(--border);
    background: var(--surface);
    font-size: 1.1rem;
    cursor: pointer;
  }
  .sign {
    padding: 0 14px;
    font-weight: 700;
  }
  .done {
    padding: 0 12px;
    font-size: 0.95rem !important;
    font-weight: 600;
    color: var(--accent);
  }
  .spacer {
    flex: 1;
  }
</style>
