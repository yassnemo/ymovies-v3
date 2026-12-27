Inter is the only bundled interface font.

Inter-latin-variable.woff2 covers Latin characters at weights 100–900.
It is loaded locally by src/lib/styles/catalog.css and preloaded in
src/app.html. The 48,256-byte file replaces the 876,576-byte TTF preload
(94.5% fewer font bytes for Latin-only text, before transfer compression).

Source (version pinned, downloaded through jsDelivr):
https://cdn.jsdelivr.net/npm/@fontsource-variable/inter@5.2.8/files/inter-latin-wght-normal.woff2

The Latin Extended, Vietnamese, Cyrillic, Cyrillic Extended, Greek, and
Greek Extended subsets load as needed. Characters outside these ranges
use the browser's fallback fonts. All subsets are served by YMovies.

Subset files and Unicode ranges come from @fontsource-variable/inter@5.2.8:
https://cdn.jsdelivr.net/npm/@fontsource-variable/inter@5.2.8/index.css

Inter-variable.ttf and Inter-variable.woff2 are retained as source assets.

Copyright Rasmus Andersson. Distributed under the SIL Open Font License;
keep the corresponding license with redistributed copies:
- Inter-OFL.txt: original TTF
- Inter-fontsource-OFL.txt: WOFF2 subsets
- Inter-ui-OFL.txt: full WOFF2 fallback

YMovies by Yassine Erradouani · https://yerradouani.me
