import assert from 'node:assert/strict';

const base = process.env.TEST_BASE_URL || 'http://localhost:5000';
const origin = 'https://ymovies.yerradouani.me';
const caseStudy = 'https://yerradouani.me/projects/ymovies';
const preview = process.env.SEO_SMOKE_PREVIEW === '1';
const requireCatalog = process.env.SEO_SMOKE_REQUIRE_CATALOG === '1';
const pages = [
  ['/', '/', true],
  ['/home', '/', true],
  ['/about', '/about', true],
  ['/genres', '/genres', true],
  ['/providers', '/providers', true],
  ['/signin?next=%2Fmy-list', '/signin', false],
  ['/missing-page', '/missing-page', false]
];
if (requireCatalog)
  pages.push(
    ['/movies?category=popular', '/movies?category=popular', true],
    ['/tv', '/tv', true],
    ['/genre/movie/action', '/genre/movie/action', true],
    ['/provider/8?type=tv', '/provider/8?type=tv', true],
    ['/movie/550', '/movie/550', true, 'Movie'],
    ['/tv/1399', '/tv/1399', true, 'TVSeries']
  );

for (const [path, canonical, indexable, titleType] of pages) {
  const response = await fetch(base + path);
  const html = await response.text();
  assert.equal(response.status, path === '/missing-page' ? 404 : 200, path);
  assert.equal(
    [...html.matchAll(/<title>/g)].length,
    1,
    path + ' has one title'
  );
  assert.equal(
    [...html.matchAll(/<meta name="description"/g)].length,
    1,
    path + ' has one description'
  );
  assert.ok(
    html.includes('rel="canonical" href="' + origin + canonical + '"'),
    path + ' canonical'
  );
  assert.equal(
    html.includes('content="noindex, follow"'),
    !indexable,
    path + ' indexing'
  );
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(response.headers.get('x-frame-options'), 'DENY');
  assert.equal(
    /\bnoindex\b/i.test(response.headers.get('x-robots-tag') || ''),
    preview || !indexable,
    path + ' X-Robots-Tag'
  );
  assert.ok(
    response.headers
      .get('content-security-policy')
      ?.includes("object-src 'none'")
  );
  const json = html.match(
    /<script type="application\/ld\+json">([\s\S]*?)<\/script>/
  )?.[1];
  assert.ok(json, path + ' structured data');
  const graph = JSON.parse(json)['@graph'];
  if (titleType)
    assert.equal(
      graph.find((entity) => entity['@type'] === titleType)?.url,
      origin + canonical,
      path + ' title entity'
    );
  if (requireCatalog)
    assert.ok(!html.includes('The catalog is temporarily unavailable'), path);
  const person = graph.find((entity) => entity['@type'] === 'Person');
  assert.equal(person.name, 'Yassine Erradouani');
  assert.equal(person.url, 'https://yerradouani.me');
  if (path === '/' || path === '/about')
    assert.ok(
      html.includes('href="' + caseStudy + '"'),
      path + ' portfolio link'
    );
  if (path === '/about')
    assert.ok(graph.some((entity) => entity['@type'] === 'ProfilePage'));
  console.log('Verified SSR metadata and headers: ' + path);
}

for (const [path, status, destination] of [
  ['/series', 307, '/tv'],
  ['/lists', 307, '/my-list'],
  ['/login', 302, '/signin']
]) {
  const response = await fetch(base + path, { redirect: 'manual' });
  assert.equal(response.status, status, path);
  assert.equal(
    new URL(response.headers.get('location'), base).href,
    new URL(destination, base).href,
    path
  );
}

if (!preview && base === origin) {
  const path = '/movie/550?utm_source=seo-smoke';
  const response = await fetch(base.replace('https:', 'http:') + path, {
    redirect: 'manual'
  });
  assert.ok([301, 308].includes(response.status), 'Permanent HTTPS redirect');
  assert.equal(response.headers.get('location'), origin + path);
}

const sitemapResponse = await fetch(base + '/sitemap.xml');
assert.equal(sitemapResponse.status, 200);
assert.match(sitemapResponse.headers.get('content-type'), /application\/xml/);
const sitemap = await sitemapResponse.text();
assert.ok(
  sitemap.startsWith(
    '<?xml version="1.0" encoding="UTF-8"?>\n<!--\n__   __   __     __    _____'
  )
);
assert.ok(sitemap.includes('Yassine Erradouani\nhttps://yerradouani.me\n-->'));
const locations = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) =>
  match[1].replaceAll('&amp;', '&')
);
assert.ok(locations.length > 60);
assert.equal(new Set(locations).size, locations.length);
if (requireCatalog) {
  assert.ok(
    locations.some((url) => /\/movie\/\d+$/.test(url)),
    'movie URLs in sitemap'
  );
  assert.ok(
    locations.some((url) => /\/tv\/\d+$/.test(url)),
    'TV URLs in sitemap'
  );
}
for (const location of locations) {
  assert.equal(new URL(location).origin, origin);
  assert.ok(!/\/(search|auth|signin|my-list)(\/|\?|$)/.test(location));
}
const robotsResponse = await fetch(base + '/robots.txt');
assert.equal(robotsResponse.status, 200);
const robots = await robotsResponse.text();
assert.ok(!robots.includes('Disallow: /\n'));
assert.ok(robots.includes('Sitemap: ' + origin + '/sitemap.xml'));
assert.ok(
  (await (await fetch(base + '/humans.txt')).text()).includes(
    'Yassine Erradouani'
  )
);
console.log('Verified sitemap, robots and developer credits.');
