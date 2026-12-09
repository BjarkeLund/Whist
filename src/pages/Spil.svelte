<script lang="ts">
  // The "Spil" tab: resume the game in progress, or set up and start a new one.
  import { liveQuery } from 'dexie'
  import { db } from '../lib/data/db'
  import { createSession, getLiveSession, today } from '../lib/data/sessions'
  import { MIN_PLAYERS } from '../lib/game/rotation'
  import GameSetup from '../lib/GameSetup.svelte'
  import LiveGame from './LiveGame.svelte'

  const live = liveQuery(async () => (await getLiveSession(db)) ?? null)

  let date = $state(today())
  let hostId: string | null = $state(null)
  let seating: string[] = $state([])
  let dealer: string | null = $state(null)
  let error = $state('')
  let starting = $state(false)

  async function start() {
    error = ''
    starting = true
    try {
      await createSession({ date, hostId, seating: [...seating], source: 'live', firstDealerId: dealer ?? seating[0] })
    } catch (err) {
      error = (err as Error).message
    } finally {
      starting = false
    }
  }
</script>

{#if $live === undefined}
  <!-- loading -->
{:else if $live}
  {#key $live.id}<LiveGame id={$live.id} />{/key}
{:else}
  <h1>Nyt spil</h1>
  <GameSetup bind:date bind:hostId bind:seating bind:dealer />
  <button class="btn btn-primary wide" disabled={seating.length < MIN_PLAYERS || starting} onclick={start}>
    {seating.length < MIN_PLAYERS ? `Vælg mindst ${MIN_PLAYERS} spillere` : 'Start spil'}
  </button>
  {#if error}<p class="error">{error}</p>{/if}
{/if}

<style>
  .wide {
    width: 100%;
    padding: 14px;
  }
</style>
