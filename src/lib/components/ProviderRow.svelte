<script lang="ts">
  import { providers } from '#lib/providers.ts';
</script>

<section class="provider-section">
  <h2>Browse by Provider <a href="/providers">Find a movie with AI →</a></h2>
  <div class="provider-rail">
    {#each providers as provider}<a
        href={'/provider/' + provider.id}
        class="provider-tile"
        ><img
          src={provider.logo}
          alt={provider.name}
          width="80"
          height="80"
          loading="lazy"
        /><span>{provider.name}</span></a
      >{/each}
  </div>
</section>

<style>
  h2 {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 6px;
  }
  h2 a {
    font-size: 13px;
    letter-spacing: 0;
    color: #b7dfff;
    font-weight: 500;
  }
  h2 a:hover {
    text-decoration: underline;
  }
</style>
