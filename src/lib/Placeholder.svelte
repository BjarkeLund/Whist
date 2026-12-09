<script lang="ts">
  let { title, text }: { title: string; text: string } = $props()
</script>

<section>
  <h1>{title}</h1>
  <p>{text}</p>
</section>

<style>
  section {
    padding: 8px 0;
  }
  h1 {
    font-size: 1.6rem;
    margin-bottom: 12px;
  }
  p {
    color: var(--muted);
    line-height: 1.5;
  }
</style>
