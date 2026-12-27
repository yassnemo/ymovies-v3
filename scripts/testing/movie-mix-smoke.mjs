import assert from 'node:assert/strict';
import { openBrowser } from './design-browser.mjs';

const base = process.env.TEST_BASE_URL || 'http://localhost:5000';
const browser = await openBrowser({ width: 390, height: 844, mobile: true });
const current = () =>
  browser.evaluate("document.querySelector('.mix-info h3 a')?.pathname");
const ready = () => browser.until("!!document.querySelector('.mix-info h3 a')");
try {
  await browser.navigate(base + '/mix', 500);
  await ready();
  const original = await current();
  assert.equal(original, '/movie/392044');
  await browser.click('.why');
  await browser.until(
    "document.querySelector('dialog[open]')?.innerText.includes('by genre')"
  );
  await browser.click('.mix-scores button');
  await browser.until("location.search.includes('mix=0')");
  assert.notEqual(await current(), original);
  await browser.navigate(base + '/mix', 500);
  await ready();
  await browser.click('.mix-results .mix-method button', 1);
  await browser.until("location.search.includes('by=genre')");
  assert.notEqual(await current(), original);
  await browser.click('.mix-results .mix-method button', 0);
  await browser.click('.mix-source');
  await browser.until("document.activeElement.type==='search'");
  if (process.env.TEST_STORY_SEARCH === '1') {
    await browser.click('.modes button', 1);
    await browser.click('.prompts button', 1);
    await browser.until(
      "document.querySelector('.results button span')?.firstChild.textContent==='The Martian'",
      105000
    );
    assert.equal(
      await browser.evaluate("location.href.includes('astronaut')"),
      false
    );
    await browser.click('.modes button', 0);
  }
  await browser.call('Input.insertText', { text: 'Her' });
  await browser.until(
    "document.querySelector('.results button span')?.firstChild.textContent==='Her'"
  );
  await browser.click('.results button');
  await browser.until(
    "document.querySelector('.mix-source strong')?.textContent==='Her'"
  );
  const rect = await browser.evaluate(
    "document.querySelector('[type=range]').getBoundingClientRect().toJSON()"
  );
  for (const [type, position] of [
    ['touchStart', 0.5],
    ['touchMove', 0.25],
    ['touchEnd', 0]
  ]) {
    await browser.call('Input.dispatchTouchEvent', {
      type,
      touchPoints: position
        ? [{ x: rect.x + rect.width * position, y: rect.y + rect.height / 2 }]
        : []
    });
  }
  await browser.until(
    "Number(new URL(location.href).searchParams.get('mix')) < 40"
  );
  const shared = await browser.evaluate('location.href');
  const selection = await current();
  await browser.navigate(shared, 500);
  await ready();
  assert.equal(await current(), selection);
  assert.equal(
    await browser.evaluate("document.querySelector('[type=range]').value"),
    new URL(shared).searchParams.get('mix')
  );
  assert.equal(
    await browser.evaluate('document.documentElement.scrollWidth'),
    390
  );
  assert.deepEqual(browser.errors, []);
  console.log(
    'Movie Mix passed on mobile. Checked both methods, film search, touch and share links.'
  );
} finally {
  await browser.close();
}
