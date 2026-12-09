<script lang="ts">
  // Temporary diagnostics for tuning the layout on iPhone. Remove once the layout is settled.
  let probe: HTMLDivElement | undefined = $state()
  let info = $state('')

  function measure() {
    if (!probe) return
    const cs = getComputedStyle(probe)
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true
    info = [
      `Hjemmeskærm-app: ${standalone ? 'ja' : 'nej'}`,
      `Vindue: ${window.innerWidth} × ${window.innerHeight}`,
      `Skærm: ${screen.width} × ${screen.height}`,
      `visualViewport: ${Math.round(window.visualViewport?.height ?? 0)}`,
      `Safe area top/bund: ${cs.paddingTop} / ${cs.paddingBottom}`,
    ].join('\n')
  }

  $effect(() => {
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  })
</script>

<div class="probe" bind:this={probe}></div>
<details>
  <summary>Skærminfo (fejlsøgning)</summary>
  <pre>{info}</pre>
</details>

<style>
  .probe {
    position: absolute;
    visibility: hidden;
    padding-top: env(safe-area-inset-top);
    padding-bottom: env(safe-area-inset-bottom);
  }
  details {
    margin-top: 24px;
    color: var(--muted);
    font-size: 0.85rem;
  }
  pre {
    white-space: pre-wrap;
    font-size: 0.85rem;
  }
</style>
