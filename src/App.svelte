<script lang="ts">
  import { router, go, type Route } from './lib/router.svelte'
  import Placeholder from './lib/Placeholder.svelte'
  import ScreenInfo from './lib/ScreenInfo.svelte'

  const tabs: { route: Route; label: string; icon: string }[] = [
    { route: 'hjem', label: 'Hjem', icon: '♠' },
    { route: 'historik', label: 'Historik', icon: '☰' },
    { route: 'spil', label: 'Spil', icon: '▶' },
    { route: 'spillere', label: 'Spillere', icon: '☺' },
  ]
</script>

<header>
  <span class="brand">♠ Whist</span>
  <button class="gear" aria-label="Indstillinger" onclick={() => go('indstillinger')}>⚙</button>
</header>

<main>
  {#if router.route === 'hjem'}
    <Placeholder title="Hjem" text="Overblik og hurtige statistikker kommer her." />
    <div class="actions">
      <button class="primary" onclick={() => go('spil')}>Nyt spil</button>
      <button class="secondary" onclick={() => go('indtast')}>Indtast spil</button>
    </div>
  {:else if router.route === 'historik'}
    <Placeholder title="Historik" text="Liste over tidligere spil kommer her." />
  {:else if router.route === 'spil'}
    <Placeholder title="Spil" text="Live-spil med pointtavle kommer her." />
  {:else if router.route === 'spillere'}
    <Placeholder title="Spillere" text="Spillere og statistik pr. person kommer her." />
  {:else if router.route === 'indtast'}
    <Placeholder title="Indtast spil" text="Indtastning af et spillet spil fra papir kommer her." />
  {:else if router.route === 'indstillinger'}
    <Placeholder title="Indstillinger" text="Eksport, import og backup kommer her." />
    <ScreenInfo />
  {/if}
</main>

<nav>
  {#each tabs as tab}
    <button class:active={router.route === tab.route} onclick={() => go(tab.route)}>
      <span class="icon">{tab.icon}</span>
      <span class="label">{tab.label}</span>
    </button>
  {/each}
</nav>

<style>
  header {
    position: sticky;
    top: 0;
    z-index: 10;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: calc(env(safe-area-inset-top) + 10px) 16px 10px;
    background: var(--green);
    color: #fff;
  }
  .brand {
    font-weight: 700;
    font-size: 1.1rem;
  }
  .gear {
    background: none;
    border: 0;
    color: #fff;
    font-size: 1.4rem;
    padding: 4px 8px;
    cursor: pointer;
  }
  main {
    padding: 16px 16px calc(var(--nav-h) + env(safe-area-inset-bottom) + 16px);
    max-width: 640px;
    margin: 0 auto;
  }
  .actions {
    display: grid;
    gap: 12px;
    margin-top: 16px;
  }
  .actions button {
    padding: 16px;
    border-radius: 12px;
    font-size: 1.05rem;
    font-weight: 600;
    cursor: pointer;
  }
  .primary {
    background: var(--green);
    color: #fff;
    border: 0;
  }
  .secondary {
    background: var(--surface);
    border: 1px solid var(--border);
  }
  nav {
    position: fixed;
    bottom: 0;
    left: 0;
    right: 0;
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    height: calc(var(--nav-h) + env(safe-area-inset-bottom));
    padding-bottom: env(safe-area-inset-bottom);
    background: var(--surface);
    border-top: 1px solid var(--border);
  }
  /* Some iOS versions stop the fixed layout viewport short of the physical screen edge in
     home-screen apps. Extend the bar's background below it so no gap can show through. */
  nav::after {
    content: '';
    position: absolute;
    top: 100%;
    left: 0;
    right: 0;
    height: 200px;
    background: var(--surface);
  }
  nav button {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    background: none;
    border: 0;
    color: var(--muted);
    cursor: pointer;
  }
  nav button.active {
    color: var(--green-soft);
    font-weight: 600;
  }
  .icon {
    font-size: 1.3rem;
    line-height: 1;
  }
  .label {
    font-size: 0.75rem;
  }
</style>
