import {
  createChunks,
  DEFAULT_COOKIE_OPTIONS,
  isChunkLike,
  parseCookieHeader,
  serializeCookieHeader
} from '@supabase/ssr';

export const authFlowParam = 'sb_flow_id';

export type AuthLinkResult = {
  problem: string;
  retryLegacyVerifier?: boolean;
};

export function authStorageKey(url: string): string {
  return `sb-${new URL(url).hostname.split('.')[0]}-auth-token`;
}

// The previous client used localStorage. Move its entry once the cookie exists.
export function migrateAuthCookie(key: string): boolean {
  try {
    const saved = localStorage.getItem(key);
    if (!saved) return false;
    if (
      parseCookieHeader(document.cookie).some(({ name }) =>
        isChunkLike(name, key)
      )
    ) {
      localStorage.removeItem(key);
      return false;
    }
    JSON.parse(saved);
    const chunks = createChunks(key, saved);
    for (const { name, value } of chunks)
      document.cookie = serializeCookieHeader(name, value, {
        ...DEFAULT_COOKIE_OPTIONS,
        secure: location.protocol === 'https:'
      });
    const cookies = parseCookieHeader(document.cookie);
    if (
      !chunks.every(({ name, value }) =>
        cookies.some((cookie) => cookie.name === name && cookie.value === value)
      )
    )
      return false;
    localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
