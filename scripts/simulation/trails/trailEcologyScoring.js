// Purpose: Score and select usable trails using endpoint, use and influence signals.

import {
  TRAIL_LIFECYCLE_STATES,
  TRAIL_INFLUENCE_KINDS
} from "./trailEcologyConstants.js";

import {
  normaliseTrailEcologyOptions,
  resolveTimestamp,
  normalisePoint,
  clampNumber,
  wasTrailUsedRecently,
  normalisePositiveNumber,
  normaliseFiniteNumber
} from "./trailEcologyValues.js";

import {
  isTrailInfluenceExpired
} from "./trailEcologyLifecycle.js";

/**
 * Score one trail for a critter or decision point.
 *
 * Higher scores are better. The score uses trail strength, lifecycle state,
 * endpoint metadata, recency of use, and generic positive/negative influences.
 *
 * @param {object} trail - Ecological trail.
 * @param {object} options - Score options.
 * @returns {number} Trail score. Negative Infinity means unusable.
 */
export function scoreTrail(
  trail,
  options = {}
) {
  if (
    !trail ||
    typeof trail !==
      "object" ||
    trail.lifecycleState ===
      TRAIL_LIFECYCLE_STATES.RETIRED
  ) {
    return Number.NEGATIVE_INFINITY;
  }

  const ecologyOptions =
    normaliseTrailEcologyOptions(
      options.options
    );

  const currentTime =
    resolveTimestamp(
      options.currentTime,
      Date.now()
    );

  const referencePoint =
    normalisePoint(
      options.point ??
      options.referencePoint ??
      options
    );

  let score =
    clampNumber(
      trail.strength,
      ecologyOptions.minimumStrength,
      ecologyOptions.maximumStrength,
      ecologyOptions.initialStrength
    );

  if (
    trail.lifecycleState ===
      TRAIL_LIFECYCLE_STATES.FADING
  ) {
    score *=
      0.5;
  }

  score +=
    scoreEndpointMetadata(
      trail,
      ecologyOptions
    );

  score +=
    scoreRecentTrailUse(
      trail,
      currentTime,
      ecologyOptions
    );

  if (referencePoint) {
    score +=
      scoreTrailInfluences({
        trail,
        point:
          referencePoint,
        influences:
          options.influences,
        options:
          ecologyOptions,
        currentTime
      });
  }

  return score;
}

/**
 * Choose the highest-scoring trail from a list.
 *
 * @param {readonly object[]} trails - Candidate trails.
 * @param {object} [options={}] - Selection options.
 * @returns {object|null} Best trail or null.
 */
export function chooseBestTrail(
  trails,
  options = {}
) {
  if (
    !Array.isArray(
      trails
    ) ||
    trails.length ===
      0
  ) {
    return null;
  }

  let bestTrail =
    null;

  let bestScore =
    Number.NEGATIVE_INFINITY;

  for (
    const trail of
    trails
  ) {
    const score =
      scoreTrail(
        trail,
        options
      );

    if (
      score >
      bestScore
    ) {
      bestTrail =
        trail;

      bestScore =
        score;
    }
  }

  return Number.isFinite(
    bestScore
  )
    ? bestTrail
    : null;
}

/**
 * Choose a weighted random trail from positive trail scores.
 *
 * The supplied random function should return a value in [0, 1). If omitted,
 * Math.random is used. Callers that need deterministic generation can pass
 * their seeded random function.
 *
 * @param {readonly object[]} trails - Candidate trails.
 * @param {object} [options={}] - Selection options.
 * @returns {object|null} Selected trail or null.
 */
export function chooseWeightedTrail(
  trails,
  options = {}
) {
  if (
    !Array.isArray(
      trails
    ) ||
    trails.length ===
      0
  ) {
    return null;
  }

  const scoredTrails =
    trails
      .map(
        (
          trail
        ) => {
          const score =
            scoreTrail(
              trail,
              options
            );

          return {
            trail,
            score:
              Number.isFinite(
                score
              )
                ? Math.max(
                    0,
                    score
                  )
                : 0
          };
        }
      )
      .filter(
        (
          scoredTrail
        ) =>
          scoredTrail.score >
            0
      );

  const totalScore =
    scoredTrails.reduce(
      (
        total,
        scoredTrail
      ) =>
        total +
        scoredTrail.score,
      0
    );

  if (
    totalScore <=
      0
  ) {
    return chooseBestTrail(
      trails,
      options
    );
  }

  const random =
    typeof options.random ===
      "function"
      ? options.random
      : Math.random;

  let threshold =
    clampNumber(
      random(),
      0,
      0.999999,
      0
    ) *
    totalScore;

  for (
    const scoredTrail of
    scoredTrails
  ) {
    threshold -=
      scoredTrail.score;

    if (
      threshold <=
        0
    ) {
      return scoredTrail.trail;
    }
  }

  return scoredTrails[
    scoredTrails.length -
      1
  ]?.trail ??
    null;
}

/**
 * Return active or fading trails from a trail list.
 *
 * @param {readonly object[]} trails - Candidate trails.
 * @returns {object[]} Usable trails.
 */
export function getUsableTrails(
  trails
) {
  if (
    !Array.isArray(
      trails
    )
  ) {
    return [];
  }

  return trails.filter(
    (
      trail
    ) =>
      trail &&
      typeof trail ===
        "object" &&
      trail.lifecycleState !==
        TRAIL_LIFECYCLE_STATES.RETIRED
  );
}

/**
 * Score endpoint metadata for one trail.
 *
 * @param {object} trail - Ecological trail.
 * @param {object} options - Ecology options.
 * @returns {number} Endpoint score.
 */
function scoreEndpointMetadata(
  trail,
  options
) {
  let score =
    0;

  if (
    trail.sourceEndpoint
  ) {
    score +=
      options.endpointScoreBonus;

    if (
      trail.sourceEndpoint.offScene ===
        true
    ) {
      score +=
        options.offSceneEndpointScoreBonus;
    }
  }

  if (
    trail.sinkEndpoint
  ) {
    score +=
      options.endpointScoreBonus;

    if (
      trail.sinkEndpoint.offScene ===
        true
    ) {
      score +=
        options.offSceneEndpointScoreBonus;
    }
  }

  return score;
}

/**
 * Score recent trail use.
 *
 * @param {object} trail - Ecological trail.
 * @param {number} currentTime - Current timestamp.
 * @param {object} options - Ecology options.
 * @returns {number} Recent-use score.
 */
function scoreRecentTrailUse(
  trail,
  currentTime,
  options
) {
  return wasTrailUsedRecently(
    trail,
    currentTime,
    options
  )
    ? options.recentUseScoreBonus
    : 0;
}

/**
 * Score generic influences against one reference point.
 *
 * @param {object} options - Score options.
 * @returns {number} Influence score contribution.
 */
function scoreTrailInfluences({
  point,
  influences,
  options,
  currentTime
}) {
  if (
    !Array.isArray(
      influences
    ) ||
    influences.length ===
      0
  ) {
    return 0;
  }

  let score =
    0;

  for (
    const influence of
    influences
  ) {
    if (
      !influence ||
      typeof influence !==
        "object" ||
      isTrailInfluenceExpired(
        influence,
        currentTime,
        options
      )
    ) {
      continue;
    }

    const influencePoint =
      normalisePoint(
        influence
      );

    if (!influencePoint) {
      continue;
    }

    const radiusPx =
      normalisePositiveNumber(
        influence.radiusPx,
        options.influenceRadiusPx
      );

    const distance =
      Math.hypot(
        point.x -
          influencePoint.x,
        point.y -
          influencePoint.y
      );

    if (
      distance >
      radiusPx
    ) {
      continue;
    }

    const falloff =
      1 -
      distance /
        radiusPx;

    const magnitude =
      Math.abs(
        normaliseFiniteNumber(
          influence.magnitude,
          1
        )
      );

    if (
      influence.kind ===
        TRAIL_INFLUENCE_KINDS.NEGATIVE
    ) {
      score -=
        magnitude *
        falloff *
        options.negativeInfluenceMultiplier;

      continue;
    }

    score +=
      magnitude *
      falloff *
      options.positiveInfluenceMultiplier;
  }

  return score;
}
