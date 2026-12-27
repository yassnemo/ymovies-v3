<script lang="ts">
  import { page } from '$app/state';
  import { useApp } from '#lib/state.ts';
  import type { PageProps } from './$types';
  let { data }: PageProps = $props();
  const app = useApp();
  $effect(() => {
    if (data.retryLegacyVerifier) app.retryLegacyAuth(page.url.href);
  });
</script>

<main class="auth-shell" id="main">
  <section class="auth-card">
    <h1>Unable to complete sign in</h1>
    <p class="error-message" role="alert">{data.problem}</p>
    <a class="button primary" href="/signin" style="margin-top:20px"
      >Return to sign in</a
    >
  </section>
</main>
