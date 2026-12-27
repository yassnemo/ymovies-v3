// Seasonal themes the site switches to on its own. Windows are in the viewer's
// local date (the server uses UTC until the browser corrects it after load).
// Ramadan and Eid follow the Umm al-Qura calendar built into Intl; local
// observance, which depends on moon sighting, can differ by a day.

export type HolidayId =
  'christmas' | 'new-year' | 'halloween' | 'ramadan' | 'eid';
export interface Holiday {
  id: HolidayId;
  greeting: string;
}
export interface HolidayState {
  /** The holiday for today's date, before the viewer's choice is applied. */
  today: Holiday | null;
  /** False when the viewer turned holiday themes off (mirrored in a cookie). */
  enabled: boolean;
  /** A ?holiday= preview, which overrides the date and the viewer's choice. */
  preview: HolidayId | 'off' | null;
}

export const HOLIDAY_COOKIE = 'ym-holidays';
export const holidayIds: HolidayId[] = [
  'christmas',
  'new-year',
  'halloween',
  'ramadan',
  'eid'
];

interface CalendarDay {
  year: number;
  month: number;
  day: number;
}
type Rule = (date: CalendarDay, hijri: CalendarDay | null) => boolean;

// Shortest window first, so a one-day holiday wins over a month-long season
// when they overlap (Ramadan reaches late December in 2030 and 2031).
const rules: [HolidayId, Rule][] = [
  [
    'new-year',
    ({ month, day }) =>
      (month === 12 && day === 31) || (month === 1 && day === 1)
  ],
  [
    'eid',
    (_, hijri) =>
      !!hijri &&
      ((hijri.month === 10 && hijri.day <= 3) ||
        (hijri.month === 12 && hijri.day >= 10 && hijri.day <= 13))
  ],
  ['halloween', ({ month, day }) => month === 10 && day >= 24],
  ['christmas', ({ month, day }) => month === 12 && day <= 26],
  ['ramadan', (_, hijri) => hijri?.month === 9]
];

const formatters = new Map<string, Intl.DateTimeFormat | null>();
function calendarDay(
  date: Date,
  calendar: 'gregory' | 'islamic-umalqura',
  timeZone?: string
): CalendarDay | null {
  const key = calendar + '|' + (timeZone ?? '');
  if (!formatters.has(key)) {
    const format = new Intl.DateTimeFormat(`en-US-u-ca-${calendar}`, {
      timeZone,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric'
    });
    // A runtime without this calendar silently falls back to Gregorian, which
    // would read September as Ramadan. Skip the calendar instead.
    formatters.set(
      key,
      format.resolvedOptions().calendar === calendar ? format : null
    );
  }
  const format = formatters.get(key);
  if (!format) return null;
  const parts = Object.fromEntries(
    format.formatToParts(date).map(({ type, value }) => [type, value])
  );
  return {
    year: Number.parseInt(parts.year ?? parts.relatedYear, 10),
    month: Number(parts.month),
    day: Number(parts.day)
  };
}

export function holidayGreeting(id: HolidayId, date = new Date()) {
  switch (id) {
    case 'christmas':
      return 'Merry Christmas';
    case 'new-year': {
      const year = date.getFullYear() + (date.getMonth() === 11 ? 1 : 0);
      return `Happy New Year ${year}`;
    }
    case 'halloween':
      return 'Happy Halloween';
    case 'ramadan':
      return 'Ramadan Kareem';
    case 'eid':
      return 'Eid Mubarak';
  }
}

export function holidayOn(date: Date, timeZone?: string): Holiday | null {
  const gregorian = calendarDay(date, 'gregory', timeZone);
  if (!gregorian) return null;
  const hijri = calendarDay(date, 'islamic-umalqura', timeZone);
  const match = rules.find(([, rule]) => rule(gregorian, hijri));
  if (!match) return null;
  // The greeting's year follows the same calendar day as the match.
  const local = new Date(gregorian.year, gregorian.month - 1, gregorian.day);
  return { id: match[0], greeting: holidayGreeting(match[0], local) };
}

export function parseHolidayPreview(
  value: string | null
): HolidayState['preview'] {
  if (value === 'off') return 'off';
  return holidayIds.includes(value as HolidayId) ? (value as HolidayId) : null;
}

export function activeHoliday(state: HolidayState, date = new Date()) {
  if (state.preview === 'off') return null;
  if (state.preview)
    return {
      id: state.preview,
      greeting: holidayGreeting(state.preview, date)
    };
  return state.enabled ? state.today : null;
}
