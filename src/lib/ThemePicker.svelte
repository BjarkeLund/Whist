<script lang="ts">
  import { theme, setTheme, type ThemeSetting } from './theme.svelte'

  const options: { value: ThemeSetting; label: string }[] = [
    { value: 'light', label: 'Lys' },
    { value: 'dark', label: 'Mørk' },
    { value: 'auto', label: 'Automatisk' },
  ]
</script>

<section>
  <h2>Udseende</h2>
  <div class="segmented" role="radiogroup" aria-label="Udseende">
    {#each options as o}
      <button
        role="radio"
        aria-checked={theme.setting === o.value}
        class:selected={theme.setting === o.value}
        onclick={() => setTheme(o.value)}>{o.label}</button
      >
    {/each}
  </div>
  <p class="hint">Automatisk følger telefonens indstilling.</p>
</section>

<style>
  section {
    margin-top: 24px;
  }
  h2 {
    font-size: 1rem;
    font-weight: 600;
    margin-bottom: 10px;
  }
  .segmented {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    background: var(--surface-2);
    border-radius: 10px;
    padding: 3px;
    gap: 3px;
  }
  .segmented button {
    border: 0;
    background: none;
    padding: 9px 0;
    border-radius: 8px;
    color: var(--muted);
    cursor: pointer;
  }
  .segmented button.selected {
    background: var(--surface);
    color: var(--text);
    font-weight: 600;
    box-shadow: 0 1px 3px rgb(0 0 0 / 0.12);
  }
  .hint {
    color: var(--muted);
    font-size: 0.85rem;
    margin: 8px 0 0;
  }
</style>
