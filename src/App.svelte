<script lang="ts">
  import { router, go, type Route } from './lib/router.svelte'
  import Placeholder from './lib/Placeholder.svelte'
  import Spillere from './pages/Spillere.svelte'
  import Indstillinger from './pages/Indstillinger.svelte'
  import Historik from './pages/Historik.svelte'
  import GameDetail from './pages/GameDetail.svelte'
  import Indtast from './pages/Indtast.svelte'
  import Spil from './pages/Spil.svelte'
  import { liveQuery } from 'dexie'
  import { getLiveSession } from './lib/data/sessions'

  const liveGame = liveQuery(async () => (await getLiveSession()) ?? null)
  import Icon, { type IconName } from './lib/Icon.svelte'

  const tabs: { route: Route; label: string; icon: IconName }[] = [
    { route: 'hjem', label: 'Hjem', icon: 'home' },
    { route: 'historik', label: 'Historik', icon: 'list' },
    { route: 'spil', label: 'Spil', icon: 'play' },
    { route: 'spillere', label: 'Spillere', icon: 'users' },
  ]
</script>

<header>
  <span class="brand">Whist</span>
  <button class="gear" class:active={router.route === 'indstillinger'} aria-label="Indstillinger" onclick={() => go('indstillinger')}>
    <Icon name="gear" size={22} />
  </button>
</header>

<main>
  {#if router.route === 'hjem'}
    <Placeholder title="Hjem" text="Overblik og hurtige statistikker kommer her." />
    <div class="actions">
      <button class="primary" onclick={() => go('spil')}>{$liveGame ? 'Fortsæt spil' : 'Nyt spil'}</button>
      <button class="secondary" onclick={() => go('indtast')}>Indtast spil</button>
    </div>
  {:else if router.route === 'historik'}
    {#if router.param}
      {#key router.param}<GameDetail id={router.param} />{/key}
    {:else}
      <Historik />
    {/if}
  {:else if router.route === 'spil'}
    <Spil />
  {:else if router.route === 'spillere'}
    <Spillere />
  {:else if router.route === 'indtast'}
    {#key router.param}<Indtast editId={router.param} />{/key}
  {:else if router.route === 'indstillinger'}
    <Indstillinger />
  {/if}
</main>

<nav>
  {#each tabs as tab}
    <button class:active={router.route === tab.route} onclick={() => go(tab.route)}>
      <Icon name={tab.icon} />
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
    padding: calc(env(safe-area-inset-top) + 8px) 12px 8px 16px;
    background: var(--header-bg);
    color: var(--header-text);
    border-bottom: 1px solid var(--border);
  }
  .brand {
    font-weight: 700;
    font-size: 1.15rem;
    letter-spacing: -0.01em;
  }
  .gear {
    display: flex;
    background: none;
    border: 0;
    color: inherit;
    padding: 8px;
    cursor: pointer;
    opacity: 0.75;
  }
  .gear.active {
    opacity: 1;
  }
  main {
    padding: 20px 16px calc(var(--nav-h) + env(safe-area-inset-bottom) + 20px);
    max-width: 640px;
    margin: 0 auto;
  }
  .actions {
    display: grid;
    gap: 10px;
    margin-top: 20px;
  }
  .actions button {
    padding: 15px;
    border-radius: 12px;
    font-size: 1.05rem;
    font-weight: 600;
    cursor: pointer;
  }
  .primary {
    background: var(--accent);
    color: var(--accent-text);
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
    background: var(--nav-bg);
    border-top: 1px solid var(--border);
  }
  nav button {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    background: none;
    border: 0;
    color: var(--muted);
    cursor: pointer;
  }
  nav button.active {
    color: var(--accent);
  }
  .label {
    font-size: 0.72rem;
    font-weight: 500;
  }
</style>
