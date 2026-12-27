/*
__   __   __     __    _____
\ \ / /  /_ |   /_ |  |___ /
 \ V /    | |    | |    |_ \
  | |     | |    | |   ___) |
  |_|     |_|    |_|  |____/

Yassine Erradouani · https://yerradouani.me
*/
import type { Handle, HandleServerError } from '@sveltejs/kit/hooks';
import { site } from '#lib/site.ts';
import {
  HOLIDAY_COOKIE,
  activeHoliday,
  holidayOn,
  parseHolidayPreview
} from '#lib/holidays.ts';
import { withTMDBRequest } from '../server/services/tmdb';

const isCloudflare = import.meta.env.MODE === 'cloudflare';
const canonicalHostname = new URL(site.origin).hostname;

export const handle: Handle = async ({ event, resolve }) => {
  if (
    isCloudflare &&
    event.url.hostname === canonicalHostname &&
    event.url.protocol === 'http:'
  ) {
    return Response.redirect(
      site.origin + event.url.pathname + event.url.search,
      308
    );
  }
  // UTC here; the browser re-checks in the viewer's own time zone after load.
  event.locals.holiday = {
    today: holidayOn(new Date(), 'UTC'),
    enabled: event.cookies.get(HOLIDAY_COOKIE) !== 'off',
    preview: parseHolidayPreview(event.url.searchParams.get('holiday'))
  };
  const holiday = activeHoliday(event.locals.holiday)?.id ?? '';
  const render = () =>
    resolve(event, {
      transformPageChunk: ({ html }) => html.replace('%ym.holiday%', holiday)
    });
  const response = await (isCloudflare ? withTMDBRequest(render) : render());
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=()'
  );
  if (event.url.protocol === 'https:')
    response.headers.set('Strict-Transport-Security', 'max-age=31536000');
  const preview =
    (isCloudflare || process.env.VERCEL_ENV === 'preview') &&
    event.url.hostname !== canonicalHostname;
  if (
    preview ||
    response.status >= 400 ||
    /^\/(api|api-test|search|signin|signup|auth|profile|settings|my-list|reset-password|confirm-reset-password|verify-email|verify-success)(\/|$)/.test(
      event.url.pathname
    )
  ) {
    response.headers.set('X-Robots-Tag', 'noindex, follow');
  }
  return response;
};

export const handleError: HandleServerError = ({ kind }) => {
  if (kind !== 'unknown') return;
  // Library exceptions can contain query parameters or credentials.
  console.error('[YMovies] Request failed.');
  return { message: 'Something went wrong. Please try again.' };
};
