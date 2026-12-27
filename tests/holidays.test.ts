import assert from 'node:assert/strict';
import test from 'node:test';
import {
  activeHoliday,
  holidayOn,
  parseHolidayPreview,
  type HolidayState
} from '../src/lib/holidays';

const on = (day: string, timeZone = 'UTC') =>
  holidayOn(new Date(day + 'T12:00:00Z'), timeZone)?.id ?? null;

test('Christmas runs from December 1 to 26', () => {
  assert.equal(on('2026-11-30'), null);
  assert.equal(on('2026-12-01'), 'christmas');
  assert.equal(on('2026-12-15'), 'christmas');
  assert.equal(on('2026-12-26'), 'christmas');
  assert.equal(on('2026-12-27'), null);
  assert.equal(
    holidayOn(new Date('2026-12-15T12:00:00Z'), 'UTC')?.greeting,
    'Merry Christmas'
  );
});

test('New Year covers December 31 and January 1 with the coming year', () => {
  assert.equal(on('2026-12-30'), null);
  assert.equal(
    holidayOn(new Date('2026-12-31T12:00:00Z'), 'UTC')?.greeting,
    'Happy New Year 2027'
  );
  assert.equal(
    holidayOn(new Date('2027-01-01T12:00:00Z'), 'UTC')?.greeting,
    'Happy New Year 2027'
  );
  assert.equal(on('2027-01-02'), null);
});

test('Halloween runs from October 24 to 31', () => {
  assert.equal(on('2026-10-23'), null);
  assert.equal(on('2026-10-24'), 'halloween');
  assert.equal(on('2026-10-31'), 'halloween');
  assert.equal(on('2026-11-01'), null);
});

test('Ramadan and both Eids follow the Umm al-Qura calendar', () => {
  // 1447 AH: Ramadan 1 = 2026-02-18, Shawwal 1 = 2026-03-20, Dhu al-Hijjah 10 = 2026-05-27.
  assert.equal(on('2026-02-17'), null);
  assert.equal(on('2026-02-18'), 'ramadan');
  assert.equal(on('2026-03-19'), 'ramadan');
  assert.equal(on('2026-03-20'), 'eid');
  assert.equal(on('2026-03-22'), 'eid');
  assert.equal(on('2026-03-23'), null);
  assert.equal(on('2026-05-26'), null);
  assert.equal(on('2026-05-27'), 'eid');
  assert.equal(on('2026-05-30'), 'eid');
  assert.equal(on('2026-05-31'), null);
  assert.equal(
    holidayOn(new Date('2026-03-20T12:00:00Z'), 'UTC')?.greeting,
    'Eid Mubarak'
  );
});

test('the shorter holiday wins when windows overlap', () => {
  // Both fall in Ramadan 1452 AH.
  assert.equal(on('2030-12-31'), 'new-year');
  assert.equal(on('2031-12-20'), 'christmas');
});

test('the viewer time zone decides the calendar day', () => {
  const instant = new Date('2026-11-30T23:30:00Z');
  assert.equal(holidayOn(instant, 'UTC'), null);
  assert.equal(holidayOn(instant, 'Asia/Tokyo')?.id, 'christmas');
});

test('previews accept known holidays and off only', () => {
  assert.equal(parseHolidayPreview('halloween'), 'halloween');
  assert.equal(parseHolidayPreview('off'), 'off');
  assert.equal(parseHolidayPreview('xmas'), null);
  assert.equal(parseHolidayPreview(null), null);
});

test('a preview overrides the date and the viewer choice', () => {
  const today = { id: 'christmas' as const, greeting: 'Merry Christmas' };
  const state = (patch: Partial<HolidayState>): HolidayState => ({
    today,
    enabled: true,
    preview: null,
    ...patch
  });
  assert.equal(activeHoliday(state({})), today);
  assert.equal(activeHoliday(state({ enabled: false })), null);
  assert.equal(activeHoliday(state({ preview: 'off' })), null);
  assert.equal(
    activeHoliday(state({ enabled: false, preview: 'halloween' }))?.id,
    'halloween'
  );
});
