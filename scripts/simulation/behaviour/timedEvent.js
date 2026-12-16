/**
 * Test whether a rate-based event begins during one elapsed interval.
 *
 * The Poisson probability keeps the configured average event rate stable when
 * behaviour updates are coalesced or run at different frame rates.
 *
 * @param {Function} random - Random-number function returning a unit value.
 * @param {number} chancePerSecond - Average event rate per second.
 * @param {number} deltaMS - Elapsed milliseconds.
 * @returns {boolean} True when the event begins during this interval.
 */
export function shouldBeginTimedEvent(
  random,
  chancePerSecond,
  deltaMS
) {
  const chance =
    Number(
      chancePerSecond
    );

  const elapsedMS =
    Number(
      deltaMS
    );

  if (
    typeof random !==
      "function" ||
    !Number.isFinite(
      chance
    ) ||
    chance <=
      0 ||
    !Number.isFinite(
      elapsedMS
    ) ||
    elapsedMS <=
      0
  ) {
    return false;
  }

  return random() <
    (
      1 -
      Math.exp(
        -chance *
          elapsedMS /
          1000
      )
    );
}
