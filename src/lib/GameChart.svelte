<script lang="ts">
  // Running totals per player across the rounds of a game.
  import {
    CategoryScale,
    Chart,
    LinearScale,
    LineController,
    LineElement,
    PointElement,
    Tooltip,
    type Plugin,
  } from 'chart.js'
  import { theme } from './theme.svelte'
  import { formatPoints } from './game/summary'

  Chart.register(LineController, LineElement, PointElement, LinearScale, CategoryScale, Tooltip)

  /** `null` = no value yet (e.g. a player who joined later); the line starts at their first value. */
  type Series = { name: string; color: string; values: (number | null)[] }
  let {
    labels,
    series,
    tooltipTitle = (label: string) => (label === 'Start' ? 'Start' : `Efter runde ${label}`),
    ariaLabel = 'Stillingen gennem spillet. Se tabellen nedenfor for tallene.',
  }: {
    labels: string[]
    series: Series[]
    /** Tooltip heading for an x-axis label (index passed second). */
    tooltipTitle?: (label: string, index: number) => string
    ariaLabel?: string
  } = $props()

  let canvas: HTMLCanvasElement | undefined = $state()

  /** Vertical guide line at the hovered round. */
  const crosshair: Plugin<'line'> = {
    id: 'crosshair',
    afterDatasetsDraw(chart) {
      const active = chart.tooltip?.getActiveElements()
      if (!active?.length) return
      const x = active[0].element.x
      const { top, bottom } = chart.chartArea
      const ctx = chart.ctx
      ctx.save()
      ctx.strokeStyle = cssVar('--muted')
      ctx.globalAlpha = 0.5
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(x, top)
      ctx.lineTo(x, bottom)
      ctx.stroke()
      ctx.restore()
    },
  }

  function cssVar(name: string) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  }

  $effect(() => {
    if (!canvas) return
    void theme.dark // rebuild when the theme changes
    const text = cssVar('--text')
    const muted = cssVar('--muted')
    const grid = cssVar('--border')
    const surface = cssVar('--surface')

    const chart = new Chart(canvas, {
      type: 'line',
      data: {
        labels,
        datasets: series.map((s) => ({
          label: s.name,
          data: s.values,
          borderColor: s.color,
          backgroundColor: s.color,
          borderWidth: 2,
          pointRadius: 0,
          pointHoverRadius: 5,
          pointHoverBorderWidth: 2,
          pointHoverBorderColor: surface,
          tension: 0,
        })),
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        interaction: { mode: 'index', intersect: false },
        layout: { padding: { top: 4, right: 4 } },
        scales: {
          x: {
            grid: { display: false },
            border: { color: grid },
            ticks: { color: muted, maxRotation: 0, autoSkipPadding: 12, font: { size: 11 } },
          },
          y: {
            grid: {
              color: (ctx) => (ctx.tick.value === 0 ? muted : grid),
              lineWidth: (ctx) => (ctx.tick.value === 0 ? 1 : 0.5),
            },
            border: { display: false },
            ticks: { color: muted, font: { size: 11 }, maxTicksLimit: 6 },
          },
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: surface,
            titleColor: text,
            bodyColor: text,
            borderColor: grid,
            borderWidth: 1,
            padding: 10,
            boxPadding: 4,
            usePointStyle: true,
            itemSort: (a, b) => (b.parsed.y ?? 0) - (a.parsed.y ?? 0),
            callbacks: {
              title: (items) => (items[0] ? tooltipTitle(items[0].label, items[0].dataIndex) : ''),
              label: (item) => ` ${item.dataset.label}: ${formatPoints(item.parsed.y ?? 0)}`,
            },
          },
        },
      },
      plugins: [crosshair],
    })
    return () => chart.destroy()
  })
</script>

<div class="chart" role="img" aria-label={ariaLabel}>
  <canvas bind:this={canvas}></canvas>
</div>

<style>
  .chart {
    position: relative;
    height: 260px;
  }
</style>
