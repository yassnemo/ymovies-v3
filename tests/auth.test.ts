import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { isRedirect } from '@sveltejs/kit';
import { createBrowserClient } from '@supabase/ssr';
import { authFlowParam } from '../src/lib/auth.ts';
import {
  loadRecovery,
  loadSignInCallback,
  loadVerification
} from '../src/server/auth.ts';

const origin = 'https://ymovies.example';
const authUrl = 'https://project.supabase.example';
const authKey = 'public-test-key';
const session = {
  access_token: 'test-access-token',
  refresh_token: 'test-refresh-token',
  expires_in: 3600,
  token_type: 'bearer',
  user: { id: 'test-user', email_confirmed_at: '2026-11-29T00:00:00Z' }
};

function browserCookies() {
  const jar = new Map<string, string>();
  const getAll = () => Array.from(jar, ([name, value]) => ({ name, value }));
  const set: Parameters<typeof loadSignInCallback>[0]['cookies']['set'] = (
    name,
    value,
    options
  ) => {
    assert.equal(options?.path, '/');
    if (options?.maxAge === 0) jar.delete(name);
    else jar.set(name, value);
  };
  const client = createBrowserClient(authUrl, authKey, {
    isSingleton: false,
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      experimental: { appendPkceFlowIdToRedirects: true }
    },
    cookies: {
      getAll,
      setAll: (updates) => {
        for (const { name, value, options } of updates)
          set(name, value, { ...options, path: '/' });
      }
    }
  });
  function event(url: URL) {
    const headers = new Headers();
    const cookies: Parameters<typeof loadSignInCallback>[0]['cookies'] = {
      get: (name) => jar.get(name),
      getAll,
      set,
      delete: (name) => {
        jar.delete(name);
      },
      serialize: () => {
        throw new Error('Unexpected cookie serialization');
      },
      parse: () => {
        throw new Error('Unexpected cookie parsing');
      }
    };
    return {
      url,
      cookies,
      headers,
      setHeaders(values: Record<string, string>) {
        assert.equal(
          new Set(Object.keys(values).map((name) => name.toLowerCase())).size,
          Object.keys(values).length
        );
        for (const [name, value] of Object.entries(values))
          headers.set(name, value);
      }
    };
  }
  return { client, event };
}

function configure(t: test.TestContext) {
  const { PUBLIC_SUPABASE_URL: url, PUBLIC_SUPABASE_ANON_KEY: key } =
    process.env;
  process.env.PUBLIC_SUPABASE_URL = authUrl;
  process.env.PUBLIC_SUPABASE_ANON_KEY = authKey;
  t.after(() => {
    if (url === undefined) delete process.env.PUBLIC_SUPABASE_URL;
    else process.env.PUBLIC_SUPABASE_URL = url;
    if (key === undefined) delete process.env.PUBLIC_SUPABASE_ANON_KEY;
    else process.env.PUBLIC_SUPABASE_ANON_KEY = key;
  });
}

test('server exchanges a browser PKCE code once using the matching flow cookie', async (t) => {
  configure(t);
  const { client, event } = browserCookies();
  const starts = await Promise.all([
    client.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${origin}/auth/callback?next=%2Fmy-list`,
        skipBrowserRedirect: true
      }
    }),
    client.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${origin}/auth/callback?next=%2F%2Fother.example`,
        skipBrowserRedirect: true
      }
    })
  ]);
  const flows = starts.map(({ data, error }) => {
    assert.equal(error, null);
    const authorize = new URL(data.url!);
    const callback = new URL(authorize.searchParams.get('redirect_to')!);
    const flowId = callback.searchParams.get(authFlowParam);
    assert.ok(flowId);
    callback.searchParams.set('code', flowId);
    return {
      flowId,
      callback,
      challenge: authorize.searchParams.get('code_challenge')
    };
  });
  const requests: string[] = [];
  t.mock.method(
    globalThis,
    'fetch',
    async (input: string, init: RequestInit) => {
      assert.equal(input, `${authUrl}/auth/v1/token?grant_type=pkce`);
      const { auth_code, code_verifier } = JSON.parse(init.body as string);
      const challenge = createHash('sha256')
        .update(code_verifier)
        .digest('base64url');
      assert.equal(
        challenge,
        flows.find((flow) => flow.flowId === auth_code)?.challenge
      );
      requests.push(auth_code);
      return Response.json(session);
    }
  );
  for (const [index, flow] of flows.entries()) {
    const request = event(flow.callback);
    await assert.rejects(
      loadSignInCallback(request),
      (error) =>
        isRedirect(error) &&
        error.status === 303 &&
        error.location === ['/my-list', '/home'][index]
    );
    assert.match(request.headers.get('cache-control') || '', /no-store/);
    assert.match(
      (await loadSignInCallback(event(flow.callback))).problem,
      /same browser/
    );
  }
  assert.deepEqual(
    requests,
    flows.map((flow) => flow.flowId)
  );
  assert.equal(
    (await client.auth.getSession()).data.session?.user.id,
    'test-user'
  );
});

test('email verification and recovery token links use the route-specific OTP type', async (t) => {
  configure(t);
  const { event } = browserCookies();
  const types: string[] = [];
  t.mock.method(
    globalThis,
    'fetch',
    async (input: string, init: RequestInit) => {
      assert.equal(input, `${authUrl}/auth/v1/verify`);
      const { token_hash, type } = JSON.parse(init.body as string);
      assert.equal(token_hash, 'email-token');
      types.push(type);
      return Response.json(session);
    }
  );
  for (const [path, load] of [
    ['/verify-email', loadVerification],
    ['/auth/reset-password', loadRecovery]
  ] as const) {
    const request = event(new URL(`${origin}${path}?token_hash=email-token`));
    await assert.rejects(
      async () => load(request),
      (error) =>
        isRedirect(error) && error.status === 303 && error.location === path
    );
    assert.match(request.headers.get('cache-control') || '', /no-store/);
  }
  assert.deepEqual(types, ['email', 'recovery']);
});
