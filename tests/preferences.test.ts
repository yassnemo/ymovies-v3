import assert from 'node:assert/strict';
import test from 'node:test';
import { get } from 'svelte/store';
import {
  activitySettings,
  normalizePreferences,
  safeNext,
  titleRating,
  toggleMedia
} from '../src/lib/preferences';
import { mediaHref, mediaKey, type Media } from '../src/lib/types/media';
import { createAppState } from '../src/lib/state';
import { readJson } from '../src/server/request';
import { preferencesSchema } from '../src/server/validation';

test('movie and TV titles with the same numeric ID remain separate library entries', () => {
  const movie: Media = { id: 42, title: 'Movie', media_type: 'movie' };
  const tv: Media = { id: 42, name: 'Series', media_type: 'tv' };
  const entries = toggleMedia([movie], tv);
  assert.equal(entries.length, 2);
  assert.deepEqual(toggleMedia(entries, movie), [tv]);
  assert.notEqual(mediaKey(movie), mediaKey(tv));
});

test('legacy TV collection items normalized with a title still route to the TV detail', () => {
  const legacy: Media = {
    id: 1399,
    name: 'Game of Thrones',
    title: 'Game of Thrones',
    first_air_date: '2011-04-17'
  };
  assert.equal(mediaHref(legacy), '/tv/1399');
});

test('malformed saved preferences cannot break the catalog or collections', () => {
  const malformed = {
    watchlist: [null, { id: -1 }, { id: 1, title: 'Valid' }],
    favoriteMovies: 'bad',
    collections: [{ id: 'a', name: 'Weekend', items: null }, null],
    appSettings: null
  };
  const normalized = normalizePreferences(malformed as never);
  assert.deepEqual(JSON.parse(JSON.stringify(normalized.watchlist)), [
    { id: 1, title: 'Valid' }
  ]);
  assert.deepEqual(normalized.favoriteMovies, []);
  assert.deepEqual(normalized.collections[0].items, []);
  assert.deepEqual(normalized.appSettings, {});
  normalized.watchlist.push({ id: 2, title: 'Other' });
  assert.deepEqual(normalizePreferences(null).watchlist, []);
});

test('legacy detail records compact before local storage and pass the preferences API validator', async () => {
  const cast = Array.from({ length: 200 }, (_, id) => ({
    id,
    name: 'Cast member',
    credits: Array(40).fill('credit')
  }));
  const items = [550, 1399, 27205, 157336].map((id) => ({
    id,
    title: `Title ${id}`,
    ...(id === 1399
      ? { name: 'Game of Thrones', first_air_date: '2011-04-17' }
      : {}),
    credits: { cast },
    reviews: { results: [{ content: 'Long review '.repeat(1500) }] },
    watchData: {
      watchProgress: 55,
      rating: 4,
      watchedAt: '2026-01-01',
      completed: false,
      lastStoppedAt: 900,
      watchDuration: 1100,
      watchCount: 2
    }
  }));
  const legacy = {
    watchlist: items,
    favoriteMovies: items.slice(0, 1),
    watchHistory: items.slice(1, 2),
    collections: [
      {
        id: 'weekend',
        name: 'Weekend',
        createdAt: '2026-01-01',
        color: 'green',
        items
      }
    ],
    appSettings: { reduceMotion: true }
  };
  const request = (value: unknown) =>
    new Request('http://localhost/api/preferences', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(value)
    });
  await assert.rejects(readJson(request({ watchlist: items })), /too complex/);
  const normalized = normalizePreferences(legacy);
  assert.ok(JSON.stringify(normalized).length < 2500);
  const saved = preferencesSchema.parse(await readJson(request(normalized)));
  assert.deepEqual(saved.watchlist?.map(mediaHref), [
    '/movie/550',
    '/tv/1399',
    '/movie/27205',
    '/movie/157336'
  ]);
  assert.equal(saved.favoriteMovies?.[0].id, 550);
  assert.deepEqual(saved.watchHistory?.[0].watchData, items[1].watchData);
  assert.deepEqual(saved.collections?.[0].items, saved.watchlist);
  assert.equal(saved.collections?.[0].color, 'green');
  assert.equal(saved.appSettings?.reduceMotion, true);
});

test('auth return URLs reject external origins and browser URL normalization tricks', () => {
  for (const value of [
    'https://example.com',
    '//example.com',
    '/\\example.com',
    '/\n/example.com',
    'javascript:alert(1)',
    null
  ])
    assert.equal(safeNext(value), '/home');
  assert.equal(safeNext('/my-list?tab=favorites'), '/my-list?tab=favorites');
});

test('legacy guest lists migrate and survive a new Svelte layout without sharing live state', async () => {
  const originalWindow = globalThis.window;
  const originalStorage = globalThis.localStorage;
  const values = new Map<string, string>();
  const local = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
    removeItem: (key: string) => {
      values.delete(key);
    }
  };
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: local
  });
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { addEventListener() {}, removeEventListener() {} }
  });
  values.set(
    'user_watchlist',
    JSON.stringify([{ id: 550, title: 'Fight Club' }])
  );
  values.set(
    'user_collections',
    JSON.stringify([
      {
        id: 'weekend',
        name: 'Weekend',
        items: [{ id: 550, title: 'Fight Club' }]
      }
    ])
  );
  const first = createAppState({ url: '', key: '' });
  const dispose = first.init();
  let disposeSecond = () => {};
  try {
    assert.equal(get(first.ready), true);
    assert.equal(get(first.preferences).watchlist[0].id, 550);
    assert.equal(get(first.preferences).collections[0].name, 'Weekend');
    await first.toggle('watchlist', {
      id: 550,
      name: 'A TV title',
      media_type: 'tv'
    });
    const second = createAppState({ url: '', key: '' });
    assert.deepEqual(get(second.preferences).watchlist, []);
    disposeSecond = second.init();
    assert.equal(get(second.preferences).watchlist.length, 2);
    await first.toggle('watchlist', { id: 550, title: 'Fight Club' });
    assert.equal(get(first.preferences).watchlist.length, 1);
    assert.equal(get(second.preferences).watchlist.length, 2);
  } finally {
    dispose();
    disposeSecond();
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: originalWindow
    });
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: originalStorage
    });
  }
});

test('two tabs apply mutations to the latest library and ratings leave progress alone', async (t) => {
  const values = new Map<string, string>();
  const listeners = new Set<(event: StorageEvent) => void>();
  const storage: Storage = {
    get length() {
      return values.size;
    },
    clear: () => values.clear(),
    key: (index) => Array.from(values.keys())[index] ?? null,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
    removeItem: (key: string) => {
      values.delete(key);
    }
  };
  t.mock.property(globalThis, 'localStorage', storage);
  const windowStub = {
    addEventListener(type: string, callback: (event: StorageEvent) => void) {
      if (type === 'storage') listeners.add(callback);
    },
    removeEventListener(type: string, callback: (event: StorageEvent) => void) {
      if (type === 'storage') listeners.delete(callback);
    }
  };
  t.mock.property(globalThis, 'window', windowStub as unknown as typeof window);
  const first = createAppState({ url: '', key: '' });
  const second = createAppState({ url: '', key: '' });
  t.after(first.init());
  t.after(second.init());
  const fightClub = { id: 550, title: 'Fight Club' };
  const inception = { id: 27205, title: 'Inception' };

  // Deliberately do not deliver storage events before both mutations.
  await Promise.all([
    first.toggle('watchlist', fightClub),
    second.toggle('watchlist', inception)
  ]);
  assert.deepEqual(
    get(second.preferences).watchlist.map(({ id }) => id),
    [27205, 550]
  );
  const event = {
    key: 'ymovies:preferences:guest',
    storageArea: storage
  } as StorageEvent;
  for (const listener of listeners) listener(event);
  assert.deepEqual(
    get(first.preferences).watchlist.map(({ id }) => id),
    [27205, 550]
  );

  await first.rate(inception, 3);
  assert.equal(get(first.preferences).watchHistory.length, 0);
  assert.equal(titleRating(get(first.preferences), inception), 3);
  await first.watch(inception, 0);
  const originalHistory = get(first.preferences).watchHistory;
  await first.rate(inception, 4);
  assert.deepEqual(get(first.preferences).watchHistory, originalHistory);
  assert.equal(titleRating(get(first.preferences), inception), 4);

  await first.update(({ appSettings }) => ({
    appSettings: {
      ...appSettings,
      notifications: { watchHistory: false, useForRecommendations: false }
    }
  }));
  // The other tab has not yet observed the opt-out event.
  await second.watch(fightClub, 100);
  const final = JSON.parse(storage.getItem(event.key!)!);
  assert.deepEqual(
    final.watchHistory.map(({ id }: Media) => id),
    [27205]
  );
  assert.equal(final.watchHistory[0].watchData.watchProgress, 0);
  assert.deepEqual(activitySettings(final.appSettings), {
    watchHistory: false,
    useForRecommendations: false,
    recommendations: true,
    newReleases: true
  });
});
