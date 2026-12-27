# Movie Mix

Two people have different ideas for movie night. Each picks a film, and a slider lets them find a story somewhere between the two. They can see why a title surfaced, save it to a watchlist or send each other the mix.

The [AI discovery guide](AI_DISCOVERY.md) covers the shared browser encoder, expanded movie and TV catalog, watchlist ranking, follow-up recommendations, streaming filters and episode recaps.

<picture>
  <source media="(max-width: 600px)" srcset="images/movie-mix-mobile.jpg" />
  <img src="images/movie-mix.jpg" alt="Movie Mix showing Knives Out and Death on the Nile with Murder on the Orient Express as the top result." width="1440" />
</picture>

## A 30-second demo

1. Run `npm run dev` and open [Movie Mix](http://localhost:5000/mix). Start with _Knives Out_ and _Death on the Nile_. At 50/50, the closest story is _Murder on the Orient Express_.
2. Open **Why this pick?** to see both similarities. The same film ranks 23rd by genre, tied on score with ten others. On plot similarity it ranks 54th for _Knives Out_ alone and first for _Death on the Nile_ alone. Click either row to see that result. Switch to **Genres** to compare.
3. Select **AI plot** and **Try another pair**. _Ocean's Eleven_ and _Heat_ bring up _The Town_, a story about a bank crew and a complicated romance. Move the slider to favor one film, then copy the link. It carries the two IDs, the balance and the ranking method.
4. Select **Change → Story**. Enter “an astronaut stranded on another planet” and press **Find**. The first film in this snapshot is _The Martian_. Select a result to bring it into the mix.

| Find a film from a description                                            | Inspect the two single-film rankings                                                     |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| ![Results for a story about a casino robbery](images/movie-mix-story.jpg) | ![The two film choices and how they affect the top match](images/movie-mix-insights.jpg) |

## Where the AI runs

The [index builder](../scripts/mix/build.mjs) uses the pretrained [all-MiniLM-L6-v2 sentence encoder](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) through [Transformers.js and the ONNX model](https://huggingface.co/Xenova/all-MiniLM-L6-v2). The builder pins the model revision and uses the quantized CPU model. It takes only the English plot summary as input, mean-pools the token representations and normalizes each 384-dimensional vector. No account data is involved.

The [TMDB Discover API](https://developer.themoviedb.org/reference/discover-movie) supplies 75 pages ordered by vote count. The builder excludes adult entries, deduplicates IDs and requires an overview, release date, title, genres and artwork. That left 1,497 films in this snapshot. This selection favors popular films. Recently released films, independent titles and non-English cinema can be underrepresented.

Each vector is scaled to its own largest absolute value and rounded to signed 8-bit integers. The browser decodes and renormalizes the vectors when the user opens `/mix`. The versioned JSON index, including metadata, is 1.52 MB or about 879 KB with gzip. Mixing two titles needs just this index and artwork from TMDB.

### Describing a film

Only submitting a story starts the [web worker](../src/lib/story-encoder.worker.ts). It uses [Hugging Face Tokenizers](https://github.com/huggingface/tokenizers.js) and [ONNX Runtime Web](https://onnxruntime.ai/docs/tutorials/web/deploy.html) to encode one description on the user's CPU. The first search loads about 39 MB of assets before compression, including WebAssembly served by the app and the pinned model and tokenizer files from Hugging Face. The browser checks the downloaded files against their integrity hashes. Later submissions reuse the worker until the user leaves Movie Mix. The app sends no description to a hosted inference service and keeps it out of share links.

The browser ranks the indexed plots by cosine similarity to the new vector and removes the two current picks. Selecting a result replaces one input. If model loading fails, title search still works. The search can miss specific details. For example, “a crew plans a casino robbery” returns _The Town_ first and _Ocean's Eleven_ third even though the first film involves a bank.

### Ranking

The [TypeScript ranker](../src/lib/movie-mix.ts) excludes both inputs and computes two cosine similarities for every remaining film. A user can switch to genre matching, which uses Jaccard similarity, the size of the tag intersection divided by the size of the union. Both methods use the same candidate set and scoring rule.

For similarities `a` and `b`, with slider position `t` between 0 and 1, the score is

```text
(1 − t) × a + t × b − t × (1 − t) × |a − b|
```

At the midpoint, the weaker similarity contributes 75% of the score. This favors films that fit both viewers. At either endpoint only one input contributes. The slider reuses the two similarity lists, so moving it requires no additional embedding or API call. Equal scores are ordered by ascending TMDB ID. Similarities measure alignment between descriptions. They do not predict the probability that someone will enjoy the film.

## Evaluation

I grouped 60 movies into 20 thematic trios. Each pair takes a turn as input at 50/50, with the third film as the retrieval target among 1,495 candidates. The [evaluation script](../scripts/mix/evaluate.ts) prints every rank, including misses. The keyword baseline uses cosine similarity on TF-IDF weighted words from the same plots as MiniLM.

| Retrieval method       | Targets in top 10 | Hit rate | Mean reciprocal rank |
| ---------------------- | ----------------: | -------: | -------------------: |
| MiniLM plot embeddings |             12/60 |    20.0% |                0.118 |
| TF-IDF keywords        |             11/60 |    18.3% |                0.090 |
| Genre overlap          |              6/60 |    10.0% |                0.029 |

Mean reciprocal rank averages `1 / target rank` over all queries. A first-place match contributes 1, a tenth-place match contributes 0.1.

_The Italian Job_ ranked second for _Ocean's Eleven_ and _Heat_, versus 14th by keywords and 106th by genre. The reverse happens too. For _Edge of Tomorrow_ and _Happy Death Day_, _Groundhog Day_ ranked 147th by MiniLM and 19th by keywords. A short synopsis can leave out the very device that connects two films.

This is a small, hand-labelled diagnostic. Queries in a trio overlap, multiple recommendations could be valid, and genre ties make the ID ordering consequential. The gap over TF-IDF is one hit. A larger evaluation with independent human judgments would be needed to establish a reliable advantage or a change in user satisfaction.

## Reproduce the results

From the project root, install the normal app dependencies with `npm ci`. The checked-in index is sufficient for the app, tests and evaluation.

```sh
node --import tsx scripts/mix/evaluate.ts
npm test
```

With the local app running, `node scripts/testing/movie-mix-smoke.mjs` checks the explanation, genre switch, title search, touch input and share link in headless Chrome. Set `TEST_BASE_URL` for a different port. Set `TEST_STORY_SEARCH=1` to include a real model download and browser inference check. The 60-query evaluation above covers two-film ranking only.

Run `node --import tsx scripts/mix/replay.ts` to export a compact JSON replay for the portfolio. The exporter scores every candidate at all 101 slider positions in both modes and saves the points where the winning film changes.

To regenerate embeddings from the included summaries, install the indexer's isolated dependencies. The first run downloads the pinned model to `.temp/mix/`.

```sh
npm ci --prefix scripts/mix --ignore-scripts
node scripts/mix/build.mjs
```

To refresh the catalog as well, supply `TMDB_API_KEY` or `TMDB_BEARER_TOKEN` in a local environment file, then run the following command.

```sh
node --env-file-if-exists=.env --env-file-if-exists=.env.local scripts/mix/build.mjs --refresh
```

Re-run the evaluation after a refresh. The script flags missing benchmark films. The same share link can return different results when the catalog changes.

Movie data and images come from TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.
