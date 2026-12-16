// scripts/debug/debugOverlayCritterDiagnostics.js

import {
  createCritterMotivationSnapshot
} from "../critterState/critterMotivation.js";

import {
  createCritterMotivationDecisionSnapshot
} from "../critterState/critterMotivationDecisions.js";

import {
  createCritterPerceptionCollectionSummary,
  createEmptyCritterPerceptionCollectionSummary
} from "../critterState/critterPerception.js";

import {
  formatDebugNumber,
  normaliseOptionalString,
  resolveNonNegativeInteger,
  resolveNullableNonNegativeInteger
} from "./debugOverlayValueUtils.js";

/**
 * Create a forward-facing critter summary for the debug overlay.
 *
 * The summary is grouped by rendered type so the overlay stays honest in
 * multi-population scenes and does not collapse everything into the active
 * configuration.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {Readonly<object>} Critter debug summary.
 */
export function createCritterDebugSummary(
  runtime
) {
  const critters =
    normaliseRuntimeCritterArray(
      runtime
    );

  const renderedCount =
    resolveNonNegativeInteger(
      runtime?.renderedPopulation,
      critters.length
    );

  const requestedCount =
    resolveNonNegativeInteger(
      runtime?.requestedPopulation,
      renderedCount
    );

  const livingCount =
    critters.filter(
      isCritterLivingForDebug
    ).length;

  const levelVisibleCount =
    critters.filter(
      (critter) =>
        critter?.visibleByLevel !==
          false
    ).length;

  const levelHiddenCount =
    critters.filter(
      (critter) =>
        critter?.visibleByLevel ===
          false
    ).length;

  const foregroundSimulationCount =
    critters.filter(
      (critter) =>
        critter?.populationSimulationForeground !==
          false
    ).length;

  const backgroundSimulationCount =
    critters.filter(
      (critter) =>
        critter?.populationSimulationForeground ===
          false
    ).length;

  const foodInterestedCount =
    critters.filter(
      isCritterInterestedInFoodForDebug
    ).length;

  const foodFeedingCount =
    critters.filter(
      isCritterFeedingAtFoodForDebug
    ).length;

  const timeSensitivitySummary =
    createCritterTimeSensitivityDebugSummary(
      critters,
      runtime
    );

  const motivationSummary =
    createCritterMotivationDebugSummary(
      critters
    );

  const perceptionSummary =
    createCritterPerceptionDebugSummary(
      critters
    );

  const typeDiagnostics =
    collectCritterTypeDiagnostics(
      critters,
      runtime
    );

  const typeSummaries =
    createCritterTypeSummaries(
      typeDiagnostics
    );

  return Object.freeze({
    renderedCount,

    requestedCount,

    livingCount,

    levelVisibleCount,

    levelHiddenCount,

    foregroundSimulationCount,

    backgroundSimulationCount,

    foodInterestedCount,

    foodFeedingCount,

    timeSensitivitySummary,

    motivationSummary,

    perceptionSummary,

    typeCount:
      typeDiagnostics.size,

    activeTypeLabel:
      resolveActiveCritterTypeLabel(
        runtime,
        typeSummaries
      ),

    activePresetLabel:
      resolveActiveCritterPresetLabel(
        runtime
      ),

    typeSummaries:
      Object.freeze(
        typeSummaries.slice(
          0,
          4
        )
      ),

    hasAdditionalTypes:
      typeSummaries.length >
        4,

    additionalTypeCount:
      Math.max(
        0,
        typeSummaries.length -
          4
      )
  });
}

/**
 * Create an empty critter debug summary.
 *
 * @returns {Readonly<object>} Empty critter debug summary.
 */
export function createEmptyCritterDebugSummary() {
  return Object.freeze({
    renderedCount:
      0,

    requestedCount:
      0,

    livingCount:
      0,

    levelVisibleCount:
      0,

    levelHiddenCount:
      0,

    foregroundSimulationCount:
      0,

    backgroundSimulationCount:
      0,

    foodInterestedCount:
      0,

    foodFeedingCount:
      0,

    timeSensitivitySummary:
      createEmptyCritterTimeSensitivityDebugSummary(),

    motivationSummary:
      createEmptyCritterMotivationDebugSummary(),

    perceptionSummary:
      createEmptyCritterPerceptionCollectionSummary(),

    typeCount:
      0,

    activeTypeLabel:
      "none",

    activePresetLabel:
      "none",

    typeSummaries:
      Object.freeze(
        []
      ),

    hasAdditionalTypes:
      false,

    additionalTypeCount:
      0
  });
}

/**
 * Return the local runtime critter array.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {object[]} Runtime critter states.
 */
export function normaliseRuntimeCritterArray(
  runtime
) {
  if (
    !Array.isArray(
      runtime?.critters
    )
  ) {
    return [];
  }

  return runtime.critters.filter(
    (
      critter
    ) =>
      critter &&
      typeof critter ===
        "object" &&
      !Array.isArray(
        critter
      )
  );
}

/**
 * Create a compact perception diagnostic summary.
 *
 * @param {object[]} critters - Runtime critter states.
 * @returns {Readonly<object>} Perception debug summary.
 */
function createCritterPerceptionDebugSummary(
  critters
) {
  return createCritterPerceptionCollectionSummary(
    critters
  );
}

/**
 * Create a compact motivation diagnostic summary.
 *
 * @param {object[]} critters - Runtime critter states.
 * @returns {Readonly<object>} Motivation debug summary.
 */
function createCritterMotivationDebugSummary(
  critters
) {
  const livingCritters =
    critters.filter(
      isCritterLivingForDebug
    );

  if (
    livingCritters.length ===
      0
  ) {
    return createEmptyCritterMotivationDebugSummary();
  }

  const snapshots =
    livingCritters.map(
      createCritterMotivationSnapshot
    );

  const decisionSnapshots =
    livingCritters.map(
      createCritterMotivationDecisionSnapshot
    );

  const activeCount =
    snapshots.filter(
      (snapshot) =>
        snapshot.enabled === true
    ).length;

  const profileCounts =
    countMotivationProfiles(
      snapshots
    );

  const profileLabel =
    createMotivationProfileSummaryLabel(
      profileCounts
    );

  const hungerTotal =
    snapshots.reduce(
      (total, snapshot) =>
        total +
        snapshot.hunger,
      0
    );

  const fearTotal =
    snapshots.reduce(
      (total, snapshot) =>
        total +
        snapshot.fear,
      0
    );

  const fatigueTotal =
    snapshots.reduce(
      (total, snapshot) =>
        total +
        snapshot.fatigue,
      0
    );

  const nonZeroCount =
    snapshots.filter(
      (snapshot) =>
        snapshot.hunger >
          0 ||
        snapshot.fear >
          0 ||
        snapshot.fatigue >
          0
    ).length;

  const hungryCount =
    countMotivationDecisions(
      decisionSnapshots,
      "hungry"
    );

  const veryHungryCount =
    countMotivationDecisions(
      decisionSnapshots,
      "veryHungry"
    );

  const satiatedCount =
    countMotivationDecisions(
      decisionSnapshots,
      "satiated"
    );

  const afraidCount =
    countMotivationDecisions(
      decisionSnapshots,
      "afraid"
    );

  const panickedCount =
    countMotivationDecisions(
      decisionSnapshots,
      "panicked"
    );

  const fatiguedCount =
    countMotivationDecisions(
      decisionSnapshots,
      "fatigued"
    );

  const exhaustedCount =
    countMotivationDecisions(
      decisionSnapshots,
      "exhausted"
    );

  const forageCount =
    countMotivationDecisions(
      decisionSnapshots,
      "shouldForage"
    );

  const huntCount =
    countMotivationDecisions(
      decisionSnapshots,
      "shouldHunt"
    );

  const fleeCount =
    countMotivationDecisions(
      decisionSnapshots,
      "shouldFlee"
    );

  const restCount =
    countMotivationDecisions(
      decisionSnapshots,
      "shouldRest"
    );

  const averageHunger =
    hungerTotal /
    snapshots.length;

  const averageFear =
    fearTotal /
    snapshots.length;

  const averageFatigue =
    fatigueTotal /
    snapshots.length;

  return Object.freeze({
    visible:
      activeCount >
        0 ||
      nonZeroCount >
        0,

    activeCount,

    nonZeroCount,

    hungryCount,

    veryHungryCount,

    satiatedCount,

    afraidCount,

    panickedCount,

    fatiguedCount,

    exhaustedCount,

    forageCount,

    huntCount,

    fleeCount,

    restCount,

    profileCounts:
      Object.freeze(
        Object.fromEntries(
          profileCounts
        )
      ),

    profileLabel,

    averageHunger,

    averageFear,

    averageFatigue,

    averageHungerLabel:
      formatDebugNumber(
        averageHunger,
        2
      ),

    averageFearLabel:
      formatDebugNumber(
        averageFear,
        2
      ),

    averageFatigueLabel:
      formatDebugNumber(
        averageFatigue,
        2
      )
  });
}

/**
 * Count true decisions in a motivation decision snapshot collection.
 *
 * @param {readonly object[]} decisionSnapshots - Decision snapshots.
 * @param {string} propertyName - Boolean property to count.
 * @returns {number} Count of true decisions.
 */
function countMotivationDecisions(
  decisionSnapshots,
  propertyName
) {
  if (
    !Array.isArray(
      decisionSnapshots
    )
  ) {
    return 0;
  }

  return decisionSnapshots.filter(
    (snapshot) =>
      snapshot?.[propertyName] ===
        true
  ).length;
}

/**
 * Count motivation profiles present in a snapshot collection.
 *
 * @param {readonly object[]} snapshots - Motivation snapshots.
 * @returns {Map<string, number>} Profile counts.
 */
function countMotivationProfiles(
  snapshots
) {
  const counts =
    new Map();

  for (const snapshot of snapshots) {
    const profileId =
      normaliseOptionalString(
        snapshot?.profileId
      ) ??
      "disabled";

    counts.set(
      profileId,
      (
        counts.get(
          profileId
        ) ??
        0
      ) +
        1
    );
  }

  return counts;
}

/**
 * Create a compact summary of the active motivation profile mix.
 *
 * @param {Map<string, number>} profileCounts - Profile counts.
 * @returns {string} Compact profile summary.
 */
function createMotivationProfileSummaryLabel(
  profileCounts
) {
  if (
    !(profileCounts instanceof Map) ||
    profileCounts.size ===
      0
  ) {
    return "disabled";
  }

  const entries =
    Array.from(
      profileCounts.entries()
    ).sort(
      (left, right) =>
        right[1] -
        left[1]
    );

  if (
    entries.length ===
      1
  ) {
    return entries[0][0];
  }

  return entries
    .slice(
      0,
      3
    )
    .map(
      ([profileId, count]) =>
        `${profileId}:${count}`
    )
    .join(
      " "
    );
}

/**
 * Create an empty motivation debug summary.
 *
 * @returns {Readonly<object>} Empty summary.
 */
function createEmptyCritterMotivationDebugSummary() {
  return Object.freeze({
    visible:
      false,

    activeCount:
      0,

    nonZeroCount:
      0,

    hungryCount:
      0,

    veryHungryCount:
      0,

    satiatedCount:
      0,

    afraidCount:
      0,

    panickedCount:
      0,

    fatiguedCount:
      0,

    exhaustedCount:
      0,

    forageCount:
      0,

    huntCount:
      0,

    fleeCount:
      0,

    restCount:
      0,

    profileCounts:
      Object.freeze({}),

    profileLabel:
      "disabled",

    averageHunger:
      0,

    averageFear:
      0,

    averageFatigue:
      0,

    averageHungerLabel:
      "0.00",

    averageFearLabel:
      "0.00",

    averageFatigueLabel:
      "0.00"
  });
}

/**
 * Determine whether a critter is currently living for the debug overlay.
 *
 * @param {object} critter - Runtime critter state.
 * @returns {boolean} True when the critter appears to be living.
 */
function isCritterLivingForDebug(
  critter
) {
  if (
    critter?.deathRecord
  ) {
    return false;
  }

  const lifecycleState =
    normaliseOptionalString(
      critter?.lifecycleState
    );

  if (
    lifecycleState &&
    lifecycleState !==
      "alive"
  ) {
    return false;
  }

  if (
    critter?.motionSuppressed ===
      true &&
    critter?.behaviourSuppressed ===
      true
  ) {
    return false;
  }

  return true;
}

/**
 * Determine whether one living critter is currently influenced by food.
 *
 * @param {object} critter - Runtime critter state.
 * @returns {boolean} True when the critter has food-interest diagnostics.
 */
function isCritterInterestedInFoodForDebug(
  critter
) {
  if (
    !isCritterLivingForDebug(
      critter
    )
  ) {
    return false;
  }

  const state =
    normaliseOptionalString(
      critter?.foodEcologyState
    );

  return state ===
    "seeking" ||
    state ===
      "feeding" ||
    Boolean(
      normaliseOptionalString(
        critter?.lastFoodEcologyNodeId
      )
    );
}

/**
 * Determine whether one living critter is inside a food feeding radius.
 *
 * @param {object} critter - Runtime critter state.
 * @returns {boolean} True when the critter is feeding.
 */
function isCritterFeedingAtFoodForDebug(
  critter
) {
  if (
    !isCritterLivingForDebug(
      critter
    )
  ) {
    return false;
  }

  return critter?.lastFoodEcologyFeeding ===
    true ||
    normaliseOptionalString(
      critter?.foodEcologyState
    ) ===
      "feeding";
}

/**
 * Create a compact time-sensitivity diagnostic summary.
 *
 * @param {object[]} critters - Runtime critter states.
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {Readonly<object>} Time-sensitivity summary.
 */
function createCritterTimeSensitivityDebugSummary(
  critters,
  runtime
) {
  const dormantCritters =
    critters.filter(
      isCritterDormantByTimeSensitivity
    );

  const dormantCount =
    dormantCritters.length;

  const activeCount =
    Math.max(
      0,
      critters.length -
        dormantCount
    );

  const roostingCount =
    dormantCritters.filter(
      isDormantCritterRoosting
    ).length;

  const fadingCount =
    dormantCritters.filter(
      isDormantCritterFading
    ).length;

  const suppressedCount =
    Math.max(
      0,
      dormantCount -
        roostingCount
    );

  const populationSummary =
    createPopulationTimeSensitivityDebugSummary(
      runtime
    );

  const runtimeState =
    normaliseRuntimeTimeSensitivityState(
      runtime
    );

  const enabled =
    runtimeState?.enabled === true ||
    populationSummary.enabled === true ||
    dormantCount >
      0;

  const source =
    normaliseOptionalString(
      runtimeState?.source?.source
    ) ??
    normaliseOptionalString(
      runtimeState?.source
    ) ??
    populationSummary.source;

  const hour24 =
    resolveNullableHour24(
      runtimeState?.hour24 ??
      runtimeState?.source?.hour24 ??
      populationSummary.hour24
    );

  const activityMultiplier =
    populationSummary.activityMultiplier;

  const renderedCount =
    populationSummary.renderedCount ??
    critters.length;

  const activeCap =
    populationSummary.activeCap;

  return Object.freeze({
    visible:
      enabled === true,

    enabled,

    source:
      source ??
      "none",

    sourceLabel:
      source ??
      "none",

    hour24,

    hourLabel:
      createHour24Label(
        hour24
      ),

    activityMultiplier,

    activityMultiplierLabel:
      createActivityMultiplierLabel(
        activityMultiplier,
        populationSummary.hasMixedActivityMultipliers
      ),

    hasMixedActivityMultipliers:
      populationSummary.hasMixedActivityMultipliers,

    activeCap,

    activeCapLabel:
      createActiveCapLabel({
        activeCap,
        renderedCount
      }),

    renderedCount,

    activeCount,

    dormantCount,

    roostingCount,

    suppressedCount,

    fadingCount
  });
}

/**
 * @returns {Readonly<object>} Empty time-sensitivity summary.
 */
function createEmptyCritterTimeSensitivityDebugSummary() {
  return Object.freeze({
    visible:
      false,

    enabled:
      false,

    source:
      "none",

    sourceLabel:
      "none",

    hour24:
      null,

    hourLabel:
      "n/a",

    activityMultiplier:
      null,

    activityMultiplierLabel:
      "n/a",

    hasMixedActivityMultipliers:
      false,

    activeCap:
      null,

    activeCapLabel:
      "n/a",

    renderedCount:
      0,

    activeCount:
      0,

    dormantCount:
      0,

    roostingCount:
      0,

    suppressedCount:
      0,

    fadingCount:
      0
  });
}

/**
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {Readonly<object>} Population-owned time diagnostics.
 */
function createPopulationTimeSensitivityDebugSummary(
  runtime
) {
  const populations =
    collectRuntimePopulationsForDebug(
      runtime
    );

  let enabled =
    false;
  let source =
    null;
  let hour24 =
    null;
  let activeCap =
    null;
  let renderedCount =
    null;

  const activityMultipliers =
    new Set();

  for (
    const population of populations
  ) {
    if (
      population?.timeSensitivityEnabled ===
        true
    ) {
      enabled =
        true;
    }

    source =
      source ??
      normaliseOptionalString(
        population?.timeSensitivitySource
      );

    hour24 =
      hour24 ??
      resolveNullableHour24(
        population?.timeSensitivityHour24
      );

    const populationActiveCap =
      resolveNullableNonNegativeInteger(
        population?.activeCritterCap
      );

    if (
      populationActiveCap !==
        null
    ) {
      activeCap =
        (
          activeCap ??
          0
        ) +
        populationActiveCap;
    }

    const populationRenderedCount =
      resolveNullableNonNegativeInteger(
        population?.renderedPopulation ??
        population?.critters?.length
      );

    if (
      populationRenderedCount !==
        null
    ) {
      renderedCount =
        (
          renderedCount ??
          0
        ) +
        populationRenderedCount;
    }

    const multiplier =
      resolveNullableActivityMultiplier(
        population?.activityMultiplier
      );

    if (
      multiplier !==
        null
    ) {
      activityMultipliers.add(
        formatDebugNumber(
          multiplier,
          4
        )
      );
    }
  }

  return Object.freeze({
    enabled,
    source,
    hour24,
    activeCap,
    renderedCount,
    activityMultiplier:
      activityMultipliers.size ===
        1
        ? Number(
          Array.from(
            activityMultipliers
          )[0]
        )
        : null,
    hasMixedActivityMultipliers:
      activityMultipliers.size >
        1
  });
}

/**
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {object|null} Runtime time sensitivity state.
 */
function normaliseRuntimeTimeSensitivityState(
  runtime
) {
  return runtime?.timeSensitivityState &&
    typeof runtime.timeSensitivityState ===
      "object"
    ? runtime.timeSensitivityState
    : null;
}

/**
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {object[]} Runtime populations.
 */
function collectRuntimePopulationsForDebug(
  runtime
) {
  const populations =
    runtime?.populations;

  if (
    populations instanceof Map
  ) {
    return Array.from(
      populations.values()
    );
  }

  return [];
}

/**
 * @param {object} critter - Runtime critter state.
 * @returns {boolean} True when time sensitivity has made it dormant.
 */
function isCritterDormantByTimeSensitivity(
  critter
) {
  return critter?.timeSensitivityActive ===
    false;
}

/**
 * @param {object} critter - Runtime critter state.
 * @returns {boolean} True when a dormant critter should roost/perch.
 */
function isDormantCritterRoosting(
  critter
) {
  return normaliseOptionalString(
    critter?.timeSensitivityInactiveBehavior
  ) ===
    "roost";
}

/**
 * @param {object} critter - Runtime critter state.
 * @returns {boolean} True while a dormant critter is fading out.
 */
function isDormantCritterFading(
  critter
) {
  if (
    isDormantCritterRoosting(
      critter
    )
  ) {
    return false;
  }

  const alpha =
    Number(
      critter?.timeSensitivityAlphaMultiplier
    );

  return Number.isFinite(
    alpha
  ) &&
    alpha >
      0;
}

/**
 * @param {unknown} value - Candidate hour.
 * @returns {number|null} Hour in 0..24.
 */
function resolveNullableHour24(
  value
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  )
    ? (
        (
          numericValue %
            24
        ) +
        24
      ) %
        24
    : null;
}

/**
 * @param {unknown} value - Candidate multiplier.
 * @returns {number|null} Finite non-negative multiplier.
 */
function resolveNullableActivityMultiplier(
  value
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  ) &&
    numericValue >=
      0
    ? numericValue
    : null;
}

/**
 * @param {number|null} hour24 - Hour in 0..24.
 * @returns {string} Clock label.
 */
function createHour24Label(
  hour24
) {
  if (
    hour24 ===
      null
  ) {
    return "n/a";
  }

  const hour =
    Math.floor(
      hour24
    );

  const minute =
    Math.round(
      (
        hour24 -
          hour
      ) *
        60
    );

  const adjustedHour =
    (
      hour +
      Math.floor(
        minute / 60
      )
    ) %
    24;

  const adjustedMinute =
    minute %
    60;

  return `${String(adjustedHour).padStart(2, "0")}:${String(adjustedMinute).padStart(2, "0")}`;
}

/**
 * @param {number|null} multiplier - Activity multiplier.
 * @param {boolean} mixed - True when populations have different multipliers.
 * @returns {string} Multiplier label.
 */
function createActivityMultiplierLabel(
  multiplier,
  mixed
) {
  if (
    mixed ===
      true
  ) {
    return "mixed";
  }

  return multiplier ===
    null
    ? "n/a"
    : `${formatDebugNumber(multiplier, 2)}x`;
}

/**
 * @param {object} options - Cap values.
 * @returns {string} Cap label.
 */
function createActiveCapLabel({
  activeCap,
  renderedCount
}) {
  return activeCap ===
    null ||
    renderedCount ===
      null
    ? "n/a"
    : `${activeCap}/${renderedCount}`;
}

/**
 * Collect rendered critter diagnostics by type label.
 *
 * @param {object[]} critters - Runtime critter states.
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {Map<string, object>} Type-label diagnostics.
 */
function collectCritterTypeDiagnostics(
  critters,
  runtime
) {
  const diagnostics =
    new Map();

  for (
    const critter of
    critters
  ) {
    const typeLabel =
      resolveCritterTypeLabel(
        critter,
        runtime
      );

    const typeDiagnostics =
      diagnostics.get(
        typeLabel
      ) ??
      {
        label:
          typeLabel,

        count:
          0,

        livingCount:
          0,

        levelVisibleCount:
          0,

        levelHiddenCount:
          0,

        foodInterestedCount:
          0,

        feedingCount:
          0,

        dormantCount:
          0,

        dormantRoostingCount:
          0,

        dormantSuppressedCount:
          0,

        dormantFadingCount:
          0
      };

    typeDiagnostics.count +=
      1;

    if (
      isCritterLivingForDebug(
        critter
      )
    ) {
      typeDiagnostics.livingCount +=
        1;
    }

    if (
      critter?.visibleByLevel ===
        false
    ) {
      typeDiagnostics.levelHiddenCount +=
        1;
    } else {
      typeDiagnostics.levelVisibleCount +=
        1;
    }

    if (
      isCritterInterestedInFoodForDebug(
        critter
      )
    ) {
      typeDiagnostics.foodInterestedCount +=
        1;
    }

    if (
      isCritterFeedingAtFoodForDebug(
        critter
      )
    ) {
      typeDiagnostics.feedingCount +=
        1;
    }

    if (
      isCritterDormantByTimeSensitivity(
        critter
      )
    ) {
      typeDiagnostics.dormantCount +=
        1;

      if (
        isDormantCritterRoosting(
          critter
        )
      ) {
        typeDiagnostics.dormantRoostingCount +=
          1;
      } else {
        typeDiagnostics.dormantSuppressedCount +=
          1;
      }

      if (
        isDormantCritterFading(
          critter
        )
      ) {
        typeDiagnostics.dormantFadingCount +=
          1;
      }
    }

    diagnostics.set(
      typeLabel,
      typeDiagnostics
    );
  }

  return diagnostics;
}

/**
 * Resolve one critter type label.
 *
 * @param {object} critter - Runtime critter state.
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {string} Type label.
 */
function resolveCritterTypeLabel(
  critter,
  runtime
) {
  return normaliseOptionalString(
    critter?.typeId
  ) ??
    normaliseOptionalString(
      critter?.critterType?.typeId
    ) ??
    normaliseOptionalString(
      critter?.preset?.typeId
    ) ??
    normaliseOptionalString(
      runtime?.activePreset?.typeId
    ) ??
    normaliseOptionalString(
      runtime?.activeScenePreset?.typeId
    ) ??
    "unknown";
}

/**
 * Create sorted critter type summary rows.
 *
 * @param {Map<string, object>} typeDiagnostics - Type diagnostics map.
 * @returns {ReadonlyArray<Readonly<object>>} Sorted type rows.
 */
function createCritterTypeSummaries(
  typeDiagnostics
) {
  return Array.from(
    typeDiagnostics.values()
  )
    .map(
      (diagnostics) =>
        Object.freeze({
          label:
            diagnostics.label,

          count:
            diagnostics.count,

          livingCount:
            diagnostics.livingCount,

          levelVisibleCount:
            diagnostics.levelVisibleCount,

          levelHiddenCount:
            diagnostics.levelHiddenCount,

          foodInterestedCount:
            diagnostics.foodInterestedCount,

          feedingCount:
            diagnostics.feedingCount,

          dormantCount:
            diagnostics.dormantCount,

          dormantRoostingCount:
            diagnostics.dormantRoostingCount,

          dormantSuppressedCount:
            diagnostics.dormantSuppressedCount,

          dormantFadingCount:
            diagnostics.dormantFadingCount
        })
    )
    .sort(
      (
        first,
        second
      ) =>
        second.count -
          first.count ||
        first.label.localeCompare(
          second.label
        )
    );
}

/**
 * Resolve the active critter type shown in the summary label.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {readonly object[]} typeSummaries - Sorted type summaries.
 * @returns {string} Active type label.
 */
function resolveActiveCritterTypeLabel(
  runtime,
  typeSummaries
) {
  return normaliseOptionalString(
    runtime?.activePreset?.typeId
  ) ??
    normaliseOptionalString(
      runtime?.activeScenePreset?.typeId
    ) ??
    normaliseOptionalString(
      runtime?.activeSceneConfiguration?.typeId
    ) ??
    normaliseOptionalString(
      typeSummaries?.[0]?.label
    ) ??
    "none";
}

/**
 * Resolve the active preset label shown in the summary label.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {string} Active preset label.
 */
function resolveActiveCritterPresetLabel(
  runtime
) {
  return normaliseOptionalString(
    runtime?.activePreset?.id
  ) ??
    normaliseOptionalString(
      runtime?.activePreset?.label
    ) ??
    normaliseOptionalString(
      runtime?.activeSceneConfiguration?.presetId
    ) ??
    normaliseOptionalString(
      runtime?.sceneConfiguration?.presetId
    ) ??
    "none";
}
