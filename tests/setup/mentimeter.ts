/**
 * The visible structure of a timed quiz slide on www.menti.com, as seen on
 * 2026-12-16. Only what the adapter relies on is copied.
 */
const page = (slide: string) => `<div id="__next"><div data-testid="voting-background">
  <div role="progressbar"></div><main>${slide}</main>
  <button type="button"><span>Share code</span></button></div></div>`;
const voter = (inner: string) => page(`<div data-testid="quiz-choices-voter">${inner}</div>`);
const title = (text: string) =>
  `<h1><h1 data-testid="voting-title" id="slide-title">${text}</h1></h1>`;

export const menti = {
  lobby: page('<h1>Trivia Quiz</h1>'),
  question: (text: string, options: readonly string[]) =>
    voter(
      `${title(text)}<span aria-hidden="true">1,000p</span><span aria-hidden="true">500p</span>` +
        options
          .map((o) => `<button type="submit" aria-label="${o}"><span>${o}</span></button>`)
          .join(''),
    ),
  loading: (text: string) => voter(`${title(text)}<span>Loading…</span>`),
  result: voter('<h1>You didn’t respond in time</h1>'),
  leaderboard: page('<div data-testid="quiz-leaderboard-voter"></div>'),
};
