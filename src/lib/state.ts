import { getContext } from 'svelte';
import { get, writable } from 'svelte/store';
import { createBrowserClient } from '@supabase/ssr';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { authFlowParam, authStorageKey, migrateAuthCookie } from './auth.ts';
import {
  activitySettings,
  emptyPreferences,
  normalizePreferences,
  titleRating,
  toggleMedia
} from './preferences.ts';
import {
  mediaKey,
  mediaType,
  type Media,
  type Preferences
} from './types/media.ts';

export const APP_STATE = Symbol('ymovies');
export function createAppState(config: { url: string; key: string }) {
  const session = writable<Session | null>(null);
  const ready = writable(false);
  const preferences = writable<Preferences>(emptyPreferences());
  const notice = writable('');
  const syncing = writable(false);
  let client: SupabaseClient | null = null;
  let owner: string | null = null;
  let generation = 0;
  let revision = 0;
  let timer: ReturnType<typeof setTimeout>;
  let saveQueue = Promise.resolve();
  let storageWriteFailed = false;
  function ensureClient() {
    if (!client && typeof window !== 'undefined' && config.url && config.key) {
      migrateAuthCookie(authStorageKey(config.url));
      client = createBrowserClient(config.url, config.key, {
        auth: { detectSessionInUrl: false },
        cookieOptions: { secure: location.protocol === 'https:' }
      });
    }
    return client;
  }
  const key = () => `ymovies:preferences:${owner || 'guest'}`;
  const read = (name: string, fallback: unknown) => {
    try {
      return JSON.parse(localStorage.getItem(name) || 'null') ?? fallback;
    } catch {
      return fallback;
    }
  };
  const persist = (value: Preferences) => {
    try {
      localStorage.setItem(key(), JSON.stringify(value));
      storageWriteFailed = false;
    } catch {
      storageWriteFailed = true;
      tell(
        'Browser storage is unavailable. Keep this tab open to retain your changes.'
      );
    }
  };
  const latest = () => {
    const saved = storageWriteFailed
      ? null
      : (read(key(), null) as Preferences | null);
    return saved ? normalizePreferences(saved) : get(preferences);
  };
  function withLock<T>(name: string, work: () => T | Promise<T>): Promise<T> {
    return globalThis.navigator?.locks
      ? navigator.locks.request(name, work)
      : Promise.resolve(work());
  }
  function tell(message: string) {
    notice.set(message);
    clearTimeout(timer);
    timer = setTimeout(() => notice.set(''), 6000);
  }
  async function api<T = unknown>(
    path: string,
    options: RequestInit = {}
  ): Promise<T> {
    const headers = new Headers(options.headers);
    const token =
      get(session)?.access_token ||
      (await client?.auth.getSession())?.data.session?.access_token;
    if (token) headers.set('Authorization', `Bearer ${token}`);
    if (options.body) headers.set('Content-Type', 'application/json');
    const response = await fetch(path, { ...options, headers });
    const body = await response.json();
    if (!response.ok)
      throw new Error(body.message || 'The request could not be completed.');
    return body as T;
  }
  function sync() {
    const userId = owner;
    if (!userId || !get(session)) return Promise.resolve();
    const version = generation;
    saveQueue = saveQueue
      .catch(() => {})
      .then(() =>
        withLock(`${key()}:sync`, async () => {
          if (version !== generation || userId !== owner) return;
          const storageKey = key();
          const body = JSON.stringify(latest());
          syncing.set(true);
          try {
            await api('/api/preferences', {
              method: 'POST',
              body
            });
            await withLock(storageKey, () => {
              if (version === generation && body === JSON.stringify(latest()))
                localStorage.removeItem(`${storageKey}:pending`);
            });
          } catch {
            if (version === generation) {
              localStorage.setItem(`${key()}:pending`, 'true');
              tell(
                'Saved on this device. Account sync will retry when you reconnect.'
              );
            }
          } finally {
            syncing.set(false);
          }
        })
      );
    return saveQueue;
  }
  async function loadUser(next: Session | null) {
    session.set(next);
    const nextOwner = next?.user.id || null;
    if (owner === nextOwner && get(ready)) return;
    owner = nextOwner;
    storageWriteFailed = false;
    const version = ++generation;
    const startRevision = revision;
    let local = read(key(), null) as Preferences | null;
    if (!local && !owner) {
      // Carry over existing local preference keys before saving the current format.
      local = normalizePreferences({
        favoriteMovies: read('user_favorites', []) as Media[],
        watchlist: read('user_watchlist', []) as Media[],
        watchHistory: read('user_watch_history', []) as Media[],
        likedGenres: read('user_liked_genres', []) as string[],
        dislikedGenres: read('user_disliked_genres', []) as string[],
        collections: read('user_collections', []) as Preferences['collections']
      });
    }
    const initial = normalizePreferences(local);
    preferences.set(initial);
    const storageKey = key();
    if (local || !owner)
      void withLock(storageKey, () => {
        if (version !== generation || revision !== startRevision) return;
        const saved = read(storageKey, null) as Preferences | null;
        const compact = saved ? normalizePreferences(saved) : initial;
        if (JSON.stringify(compact) !== JSON.stringify(saved)) persist(compact);
        preferences.set(compact);
      });
    ready.set(true);
    if (!next) return;
    try {
      const remote = await api<Preferences & { _isDefault?: boolean }>(
        '/api/preferences'
      );
      const shouldSync = await withLock(storageKey, () => {
        if (version !== generation) return false;
        if (read(`${storageKey}:pending`, false) || revision !== startRevision)
          return true;
        const saved = read(storageKey, null) as Preferences | null;
        if (
          saved &&
          JSON.stringify(normalizePreferences(saved)) !==
            JSON.stringify(initial)
        )
          return false;
        const value = normalizePreferences(
          remote._isDefault
            ? (read('ymovies:preferences:guest', local) as Preferences)
            : remote
        );
        preferences.set(value);
        persist(value);
        return !!remote._isDefault;
      });
      if (shouldSync && version === generation) await sync();
    } catch {
      if (version === generation)
        tell(
          'Your library is available on this device. Account sync is temporarily unavailable.'
        );
    }
  }
  function init() {
    ensureClient();
    const subscription = client?.auth.onAuthStateChange((_event, next) => {
      // Supabase callbacks must return before making another auth request.
      queueMicrotask(() => {
        void loadUser(next);
      });
    }).data.subscription;
    if (client)
      client.auth
        .getSession()
        .then(({ data }) => loadUser(data.session))
        .catch(() => loadUser(null));
    else void loadUser(null);
    const online = () => {
      if (read(`${key()}:pending`, false)) void sync();
    };
    const storageChanged = (event: StorageEvent) => {
      if (event.storageArea !== localStorage || event.key !== key()) return;
      preferences.set(latest());
    };
    window.addEventListener('online', online);
    window.addEventListener('storage', storageChanged);
    return () => {
      subscription?.unsubscribe();
      window.removeEventListener('online', online);
      window.removeEventListener('storage', storageChanged);
      clearTimeout(timer);
    };
  }
  async function update(
    patch:
      | Partial<Preferences>
      | ((current: Preferences) => Partial<Preferences> | undefined)
  ) {
    const version = generation;
    const storageKey = key();
    const changed = await withLock(storageKey, () => {
      if (version !== generation) return false;
      const current = latest();
      const changes = typeof patch === 'function' ? patch(current) : patch;
      if (!changes) return false;
      revision++;
      const next = normalizePreferences({ ...current, ...changes });
      preferences.set(next);
      if (owner) {
        try {
          localStorage.setItem(`${storageKey}:pending`, 'true');
        } catch {}
      }
      persist(next);
      return true;
    });
    if (changed && version === generation) await sync();
  }
  function toggle(kind: 'watchlist' | 'favoriteMovies', item: Media) {
    // Apply the action the tab displayed, even if another tab already did it.
    const remove = get(preferences)[kind].some(
      (entry) => mediaKey(entry) === mediaKey(item)
    );
    return update((current) => {
      const saved = current[kind].some(
        (entry) => mediaKey(entry) === mediaKey(item)
      );
      if (saved !== remove) return;
      return { [kind]: toggleMedia(current[kind], item) };
    });
  }
  function rate(item: Media, rating: number) {
    return update(({ appSettings }) => ({
      appSettings: {
        ...appSettings,
        titleRatings: {
          ...(appSettings.titleRatings as Record<string, number> | undefined),
          [mediaKey(item)]: rating
        }
      }
    }));
  }
  async function watch(item: Media, progress = 100) {
    const version = generation;
    let recorded = false;
    await update((prefs) => {
      if (!activitySettings(prefs.appSettings).watchHistory) {
        tell('Turn on Save watch history in Settings to record progress.');
        return;
      }
      recorded = true;
      const previous = prefs.watchHistory.find(
        (entry) => mediaKey(entry) === mediaKey(item)
      );
      return {
        watchHistory: [
          {
            ...item,
            watchData: {
              ...previous?.watchData,
              watchProgress: progress,
              completed: progress === 100,
              watchedAt: new Date().toISOString(),
              rating: titleRating(prefs, item)
            }
          },
          ...prefs.watchHistory.filter(
            (other) => mediaKey(other) !== mediaKey(item)
          )
        ]
      };
    });
    if (
      recorded &&
      version === generation &&
      get(session) &&
      mediaType(item) === 'movie'
    ) {
      try {
        await withLock(`${key()}:progress:${item.id}`, async () => {
          if (version !== generation) return;
          const current = latest();
          if (!activitySettings(current.appSettings).watchHistory) return;
          const saved = current.watchHistory.find(
            (entry) => mediaKey(entry) === mediaKey(item)
          );
          if (saved?.watchData?.watchProgress !== progress) return;
          await api('/api/history', {
            method: 'POST',
            body: JSON.stringify({
              movieId: item.id,
              watchProgress: progress,
              rating: titleRating(current, item) ?? undefined
            })
          });
        });
      } catch {
        tell(
          'Watch history saved on this device. Progress sync is temporarily unavailable.'
        );
      }
    }
  }
  function auth() {
    const active = ensureClient();
    if (!active)
      throw new Error(
        'Sign in is not configured. Add the Supabase public environment variables.'
      );
    return active.auth;
  }
  function retryLegacyAuth(href: string) {
    if (!config.url) return;
    const url = new URL(href);
    if (!url.searchParams.has('code')) return;
    const flowId = url.searchParams.get(authFlowParam);
    if (flowId !== null && !/^[A-Za-z0-9_-]{8,64}$/.test(flowId)) return;
    const scope = flowId ? `-flow-${flowId}` : '';
    if (
      migrateAuthCookie(`${authStorageKey(config.url)}${scope}-code-verifier`)
    )
      location.replace(url.href);
  }
  return {
    session,
    ready,
    preferences,
    notice,
    syncing,
    retryLegacyAuth,
    init,
    api,
    update,
    toggle,
    watch,
    rate,
    tell,
    auth
  };
}
export type AppState = ReturnType<typeof createAppState>;
export const useApp = () => getContext<AppState>(APP_STATE);
