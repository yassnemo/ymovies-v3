import { createServerClient } from '@supabase/ssr';
import { redirect, type RequestEvent } from '@sveltejs/kit';
import { authFlowParam, type AuthLinkResult } from '#lib/auth.ts';
import { safeNext } from '#lib/preferences.ts';

export function publicAuthConfig() {
  return {
    url:
      process.env.PUBLIC_SUPABASE_URL ||
      process.env.VITE_SUPABASE_URL ||
      process.env.SUPABASE_URL ||
      '',
    key:
      process.env.PUBLIC_SUPABASE_ANON_KEY ||
      process.env.VITE_SUPABASE_ANON_KEY ||
      ''
  };
}

type AuthEvent = Pick<RequestEvent, 'url' | 'cookies' | 'setHeaders'>;
const expired =
  'This link could not be verified. Request a new link or start sign-in again.';

async function completeAuthLink(
  event: AuthEvent,
  type: 'email' | 'recovery',
  destination: string
): Promise<AuthLinkResult> {
  const { url, cookies, setHeaders } = event;
  const params = url.searchParams;
  const headers = new Headers({
    'cache-control': 'private, no-store'
  });
  try {
    if (params.has('error') || params.has('error_code')) {
      return {
        problem:
          params.get('error') === 'access_denied'
            ? 'Cancelled. You can try signing in again.'
            : expired
      };
    }
    const code = params.get('code');
    const tokenHash = params.get('token_hash');
    const config = publicAuthConfig();
    if ((!code && !tokenHash) || !config.url || !config.key)
      return { problem: expired };

    const { auth } = createServerClient(config.url, config.key, {
      cookieOptions: { secure: url.protocol === 'https:' },
      cookies: {
        getAll: () => cookies.getAll(),
        setAll: (updates, cacheHeaders) => {
          for (const { name, value, options } of updates)
            cookies.set(name, value, { ...options, path: '/' });
          for (const [name, value] of Object.entries(cacheHeaders))
            headers.set(name, value);
        }
      }
    });
    const result = code
      ? await auth.exchangeCodeForSession(code, {
          flowId: params.get(authFlowParam) ?? undefined
        })
      : await auth.verifyOtp({ token_hash: tokenHash!, type });
    if (result.error?.code === 'pkce_code_verifier_not_found')
      return {
        problem:
          'Open a fresh link in the same browser where you started, or start sign-in again.',
        retryLegacyVerifier: true
      };
    if (result.error || !result.data.session) return { problem: expired };
  } finally {
    setHeaders(Object.fromEntries(headers));
  }
  redirect(303, destination);
}

export function loadSignInCallback(event: AuthEvent) {
  return completeAuthLink(
    event,
    'email',
    safeNext(event.url.searchParams.get('next'))
  );
}

function loadEmailLink(event: AuthEvent, type: 'email' | 'recovery') {
  const { searchParams, pathname } = event.url;
  if (
    ['code', 'token_hash', 'error', 'error_code'].some((key) =>
      searchParams.has(key)
    )
  )
    return completeAuthLink(event, type, pathname);
  return { problem: '' } satisfies AuthLinkResult;
}

export const loadRecovery = (event: AuthEvent) =>
  loadEmailLink(event, 'recovery');
export const loadVerification = (event: AuthEvent) =>
  loadEmailLink(event, 'email');
