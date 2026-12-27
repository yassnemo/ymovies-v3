# AI discovery in YMovies

A viewer can remember the plot and forget the title. On 27 December 2026, searching the title catalog for “astronaut stranded on a planet” returned no results. In **AI Story**, the same idea brings up _The Martian_. The model runs in a browser worker and the cards show the plot evidence behind the suggestions.

![A search for an astronaut stranded on another planet puts The Martian first and includes Scavengers Reign among the results.](images/ai-story.jpg)

## Try the five features

Run `npm run dev` and use the URLs below. Set the server's TMDB credentials for catalog pages, episode information and provider data.

| Where                                                                            | Try it                                                                                                         | What happens                                                                                                                                                |
| -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Search](http://localhost:5000/search) → AI Story                                | Enter “a chemistry teacher turns to crime” and choose TV shows.                                                | Search compares the clue with plot summaries. A failed title search also offers to reuse the words in story mode.                                           |
| [My Lists](http://localhost:5000/my-list?tab=watchlist) → Pick from my watchlist | Save a few movies or shows, then ask for “something funny”.                                                    | The browser ranks saved titles only. Removing one also removes it from the results.                                                                         |
| [Inception](http://localhost:5000/movie/27205) → More like this, but…            | Ask for “less complicated” and follow up with “make it funnier”.                                               | Each turn combines the original title with the last three preferences. **Start over** clears them. The original related titles remain below for comparison. |
| [Providers](http://localhost:5000/providers) → What can I stream tonight?        | Ask for “a thriller on Netflix in Morocco under two hours”. Check the four editable fields and press **Find**. | The app checks the selected country, service, genre and maximum runtime against movie details and streaming offers.                                         |
| [Severance](http://localhost:5000/tv/95396) → Episodes → Catch me up             | Mark episodes 1, 2 and 4 watched. Pick episode 2 and optionally enter a character name.                        | The recap stops before the gap. Each selected sentence links to its episode. Later episode titles, images and plots stay hidden while the panel is open.    |

## What runs where

The [browser worker](../src/lib/story-encoder.worker.ts) uses quantized MiniLM and ONNX Runtime Web. Model and runtime assets load on the first explicit request, about 39 MB before compression. The browser verifies pinned tokenizer and model files from Hugging Face. There is no hosted inference call. A failed load offers a retry, and ordinary title search remains available. Text typed into the ordinary title field still goes to catalog autocomplete.

The [ranking code](../src/lib/story-discovery.ts) compares normalized 384-dimensional embeddings. General search also weights exact terms by how unusual they are in the candidate plots. “Chemistry teacher” was easy to lose in a long synopsis. Adding the term signal moved _Breaking Bad_ into the top five in the mixed movie and TV search. Saved titles and provider results missing from the index are encoded locally from their synopsis, falling back to their title if needed.

For follow-ups, the base score weights the original plot at 53% and the requested change at 47%. Shared genres and mood cues adjust the ordering. Requests for simpler stories reduce the weight of plots similar to descriptions of complex mysteries or time travel. Tone and complexity are approximations. The model has no access to the film itself.

The recap uses extractive summarization. The eligibility check starts at episode one of the selected season and stops at a gap or a mismatched episode ID. Only descriptions up to the viewer's cutoff enter the encoder. Without a topic, selection favors representative and recent sentences. A topic switches selection to semantic relevance. The panel restores episode order and shows at most one source sentence per episode. It cannot reconstruct events missing from the source summaries.

## Streaming verification

![Netflix in Morocco, thriller, 119 minutes and four subscription results with watch options.](images/ai-stream.jpg)

The [streaming search](../src/lib/streaming-search.ts) recognizes common English phrases and exposes the resulting filters for correction. “Under two hours” means 119 minutes maximum. The browser sends structured filters and movie IDs to the app's TMDB gateway. The plot request stays local.

The app reranks one [TMDB discovery page](https://developer.themoviedb.org/reference/discover-movie) and checks up to 12 movie records for up to four matching offers. Each must have a known runtime and a matching subscription, free or ad-supported offer in the selected country. [JustWatch data via TMDB](https://developer.themoviedb.org/reference/movie-watch-providers) supplies the watch links. The search excludes rentals and purchases. Offers change and the sample is limited, so an empty selection cannot establish that a service has no matching movies.

## Checks and coverage

The [mobile Chrome test](../scripts/testing/story-search-smoke.mjs) found the intended title in the first five results for 9 of 10 hand-written clues on 27 December 2026. _Titanic_ was outside the first five. The first request took 13.5 seconds with model download and the next nine took 159–189 ms each, including test polling. These are observations from one run. Two clues informed development, so the test is a regression check with no claim of general accuracy. The separate [Movie Mix evaluation](MOVIE_MIX.md) still uses its original movie index.

The expanded index contains **1,774 movies and 787 series**. These counts compare visible cards against the two snapshots by media type and TMDB ID.

| Sample on 27 December      | Original 1,497 films | Expanded index |
| -------------------------- | -------------------: | -------------: |
| Daily Top 10               |              2 of 10 |       10 of 10 |
| Trending Movies            |              3 of 20 |       20 of 20 |
| Top rated movies           |             11 of 20 |       20 of 20 |
| _Inception_ related titles |             11 of 20 |       11 of 20 |
| _Severance_ related titles |              0 of 20 |        5 of 20 |
| Netflix provider page      |              7 of 20 |       20 of 20 |

Catalog coverage changes with the live site. AI Story searches a snapshot. Title search can still locate titles outside it.

## Reproduce

Run `npm test` for ranking, filtering, verification and spoiler-boundary tests. With Chrome and the app running, `node scripts/testing/story-search-smoke.mjs` runs the ten clues. Set `TEST_BASE_URL` to override the default localhost address.

The [index builder](../scripts/mix/build.mjs) keeps the original Movie Mix file intact when using `--stories`. The first two commands rebuild the extension from its saved summaries. The final command also refreshes the source titles from TMDB. When changing the original Movie Mix snapshot, refresh the extension against it as well.

```sh
npm ci --prefix scripts/mix --ignore-scripts
node scripts/mix/build.mjs --stories
node --env-file-if-exists=.env --env-file-if-exists=.env.local scripts/mix/build.mjs --stories --refresh
```
