import { onDestroy } from 'svelte';
import { StoryClient } from './story-client.ts';

export function storyTask<T>() {
  const client = new StoryClient();
  let controller: AbortController | undefined;
  let result = $state.raw<T>();
  let busy = $state(false);
  let error = $state('');
  function reset() {
    controller?.abort();
    result = undefined;
    busy = false;
    error = '';
  }
  function close() {
    reset();
    client.dispose();
  }
  onDestroy(close);
  async function run(
    job: (client: StoryClient, signal: AbortSignal) => Promise<T>
  ) {
    reset();
    controller = new AbortController();
    const { signal } = controller;
    busy = true;
    try {
      const next = await job(client, signal);
      if (!signal.aborted) result = next;
    } catch (e) {
      if (!signal.aborted) {
        error =
          e instanceof Error ? e.message : 'Something went wrong. Try again.';
        busy = false;
        controller.abort();
      }
    } finally {
      if (!signal.aborted) busy = false;
    }
  }
  return {
    get busy() {
      return busy;
    },
    get error() {
      return error;
    },
    get result() {
      return result;
    },
    run,
    reset,
    close
  };
}
