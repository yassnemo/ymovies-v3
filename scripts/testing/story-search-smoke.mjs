import assert from 'node:assert/strict';
import { openBrowser } from './design-browser.mjs';

// Smoke cases, not a held-out evaluation. The first two motivated ranking changes.
const cases = [
  ['An astronaut stranded on another planet', 'The Martian'],
  ['A chemistry teacher turns to crime', 'Breaking Bad'],
  [
    'Coworkers have their office memories separated from their home lives',
    'Severance'
  ],
  ['A clownfish crosses the ocean looking for his son', 'Finding Nemo'],
  ['Scientists bring extinct dinosaurs back for a theme park', 'Jurassic Park'],
  ['Two lovers meet on a doomed ocean liner', 'Titanic'],
  [
    'A boy discovers he can do magic and goes to a wizard school',
    "Harry Potter and the Philosopher's Stone"
  ],
  ['A chef forms an unexpected alliance with a rat in Paris', 'Ratatouille'],
  [
    'A little boy vanishes in a town with a parallel universe',
    'Stranger Things'
  ],
  [
    'A desperate father and daughter try to survive a zombie outbreak on a train',
    'Train to Busan'
  ]
];
const base = process.env.TEST_BASE_URL || 'http://localhost:5000';
const browser = await openBrowser({ width: 390, height: 844, mobile: true });
try {
  await browser.navigate(base + '/search', 500);
  await browser.until("!!document.querySelector('[data-app-ready=true]')");
  await browser.click('.search-modes button', 1);
  await browser.until("!!document.querySelector('[data-story=search] input')");
  let hits = 0;
  for (const [query, title] of cases) {
    const start = Date.now();
    await browser.evaluate(`(()=>{
     const field=document.querySelector('[data-story=search] input');
     field.value=${JSON.stringify(query)};
     field.dispatchEvent(new Event('input',{bubbles:true}));
   })()`);
    await browser.evaluate(
      "document.querySelector('[data-story=search] form').requestSubmit()"
    );
    await browser.until(
      "!!document.querySelector('.story-results,[data-story=search] [role=alert]')",
      110000
    );
    const top = await browser.evaluate(
      "Array.from(document.querySelectorAll('.story-copy>a'),a=>a.textContent).slice(0,5)"
    );
    assert.ok(top.length, 'Story search did not return any results');
    const rank = top.indexOf(title) + 1;
    if (rank) hits++;
    console.log(title, rank || 'outside top 5', Date.now() - start + 'ms');
    assert.equal(await browser.evaluate('location.search'), '');
  }
  console.log(
    hits + '/' + cases.length + ' clues found their target in the first five'
  );
  assert.ok(hits >= 6, 'Story search quality regression');
  assert.equal(
    await browser.evaluate('document.documentElement.scrollWidth'),
    390
  );
  assert.deepEqual(browser.errors, []);
} finally {
  await browser.close();
}
