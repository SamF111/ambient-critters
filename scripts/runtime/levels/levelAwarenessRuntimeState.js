// scripts/runtime/levels/levelAwarenessRuntimeState.js

import {
  BASE_CRITTER_LEVEL_ID,
  BASE_CRITTER_LEVEL_LABEL,
  CRITTER_LEVEL_PROVIDERS,
  DEFAULT_FALLBACK_ACTIVE_ELEVATION_BAND,
  DEFAULT_CRITTER_LEVEL_PROVIDER_MODE,
  DEFAULT_CRITTER_LEVEL_SELECTION_MODE
} from "../../module/moduleConstants.js";

import {
  normaliseLevelId,
  normaliseLevelLabel,
  normaliseLevelProvider,
  normaliseLevelProviderMode,
  normaliseLevelSelectionMode,
  normaliseNullableTimestampForDiagnostics,
  normaliseNonNegativeIntegerForRuntime
} from "../state/runtimeStateShared.js";

/**
 * Create the mutable level-awareness runtime state.
 *
 * @returns {object} Runtime level-awareness state.
 */
export function createLevelAwarenessRuntimeState() {
  return {
    provider:
      CRITTER_LEVEL_PROVIDERS.BASE,

    providerMode:
      DEFAULT_CRITTER_LEVEL_PROVIDER_MODE,

    selectionMode:
      DEFAULT_CRITTER_LEVEL_SELECTION_MODE,

    levelId:
      BASE_CRITTER_LEVEL_ID,

    levelLabel:
      BASE_CRITTER_LEVEL_LABEL,

    elevationBand:
      createBasePointElevationBand(),

    populationLevel:
      createBaseLevelSnapshot(),

    availableLevels:
      Object.freeze([
        createBaseLevelSnapshot()
      ]),

    activeViewedLevel:
      null,

    activeElevationBand:
      createBasePointElevationBand(),

    missingLevelId:
      null,

    fallbackReason:
      null,

    revision:
      0,

    builtAt:
      null
  };
}

/**
 * Ensure a runtime owner has a valid level-awareness state object.
 *
 * @param {object} runtime - Runtime owner/state.
 * @returns {object} Level-awareness state.
 */
export function ensureLevelAwarenessRuntimeState(
  runtime
) {
  if (
    !runtime ||
    typeof runtime !== "object"
  ) {
    return createLevelAwarenessRuntimeState();
  }

  if (
    !runtime.levelAwareness ||
    typeof runtime.levelAwareness !== "object"
  ) {
    runtime.levelAwareness =
      createLevelAwarenessRuntimeState();
  }

  const state =
    runtime.levelAwareness;

  state.provider =
    normaliseLevelProvider(
      state.provider
    );

  state.providerMode =
    normaliseLevelProviderMode(
      state.providerMode
    );

  state.selectionMode =
    normaliseLevelSelectionMode(
      state.selectionMode
    );

  state.levelId =
    normaliseLevelId(
      state.levelId
    );

  state.levelLabel =
    normaliseLevelLabel(
      state.levelLabel
    );

  state.elevationBand =
    normaliseRuntimeElevationBand(
      state.elevationBand
    );

  state.populationLevel =
    normaliseLevelSnapshot(
      state.populationLevel ??
      {
        provider:
          state.provider,
        levelProvider:
          state.provider,
        levelId:
          state.levelId,
        levelLabel:
          state.levelLabel,
        elevationBand:
          state.elevationBand
      }
    );

  state.availableLevels =
    normaliseAvailableLevels(
      state.availableLevels
    );

  state.activeViewedLevel =
    normaliseOptionalLevelSnapshot(
      state.activeViewedLevel
    );

  state.activeElevationBand =
    resolveRuntimeActiveElevationBand({
      state,
      explicitBand:
        state.activeElevationBand
    });

  state.missingLevelId =
    normaliseOptionalString(
      state.missingLevelId
    );

  state.fallbackReason =
    normaliseOptionalString(
      state.fallbackReason
    );

  state.revision =
    normaliseNonNegativeIntegerForRuntime(
      state.revision
    );

  state.builtAt =
    normaliseNullableTimestampForDiagnostics(
      state.builtAt
    );

  return state;
}

/**
 * Store a complete level-awareness snapshot.
 *
 * @param {object} runtime - Runtime owner/state.
 * @param {object} snapshot - Level-awareness snapshot.
 * @returns {object} Stored state.
 */
export function storeLevelAwarenessSnapshot(
  runtime,
  snapshot
) {
  const state =
    ensureLevelAwarenessRuntimeState(
      runtime
    );

  state.provider =
    normaliseLevelProvider(
      snapshot?.provider
    );

  state.providerMode =
    normaliseLevelProviderMode(
      snapshot?.providerMode
    );

  state.selectionMode =
    normaliseLevelSelectionMode(
      snapshot?.selectionMode
    );

  state.levelId =
    normaliseLevelId(
      snapshot?.levelId
    );

  state.levelLabel =
    normaliseLevelLabel(
      snapshot?.levelLabel
    );

  state.elevationBand =
    normaliseRuntimeElevationBand(
      snapshot?.elevationBand
    );

  state.populationLevel =
    normaliseLevelSnapshot(
      snapshot?.populationLevel ??
      snapshot
    );

  state.availableLevels =
    normaliseAvailableLevels(
      snapshot?.availableLevels
    );

  state.activeViewedLevel =
    normaliseOptionalLevelSnapshot(
      snapshot?.activeViewedLevel
    );

  state.activeElevationBand =
    resolveRuntimeActiveElevationBand({
      state,
      explicitBand:
        snapshot?.activeElevationBand
    });

  state.missingLevelId =
    normaliseOptionalString(
      snapshot?.missingLevelId
    );

  state.fallbackReason =
    normaliseOptionalString(
      snapshot?.fallbackReason
    );

  incrementLevelAwarenessRevision(
    runtime,
    snapshot?.builtAt ??
      Date.now()
  );

  return state;
}

/**
 * Store available level options.
 *
 * @param {object} runtime - Runtime owner/state.
 * @param {readonly object[]} availableLevels - Available levels.
 * @returns {readonly Readonly<object>[]} Stored levels.
 */
export function setAvailableLevels(
  runtime,
  availableLevels
) {
  const state =
    ensureLevelAwarenessRuntimeState(
      runtime
    );

  state.availableLevels =
    normaliseAvailableLevels(
      availableLevels
    );

  incrementLevelAwarenessRevision(
    runtime
  );

  return state.availableLevels;
}

/**
 * Store the actively viewed level.
 *
 * @param {object} runtime - Runtime owner/state.
 * @param {object|null} activeViewedLevel - Active viewed level.
 * @returns {Readonly<object>|null} Stored viewed level.
 */
export function setActiveViewedLevel(
  runtime,
  activeViewedLevel
) {
  const state =
    ensureLevelAwarenessRuntimeState(
      runtime
    );

  state.activeViewedLevel =
    normaliseOptionalLevelSnapshot(
      activeViewedLevel
    );

  state.activeElevationBand =
    resolveRuntimeActiveElevationBand({
      state
    });

  incrementLevelAwarenessRevision(
    runtime
  );

  return state.activeViewedLevel;
}

/**
 * Store the selected population level.
 *
 * @param {object} runtime - Runtime owner/state.
 * @param {object} populationLevel - Selected population level.
 * @returns {Readonly<object>} Stored population level snapshot.
 */
export function setPopulationLevel(
  runtime,
  populationLevel
) {
  const state =
    ensureLevelAwarenessRuntimeState(
      runtime
    );

  const level =
    normaliseLevelSnapshot(
      populationLevel
    );

  state.provider =
    level.provider;

  state.levelId =
    level.levelId;

  state.levelLabel =
    level.levelLabel;

  state.elevationBand =
    level.elevationBand;

  state.populationLevel =
    level;

  if (
    state.activeViewedLevel ===
      null
  ) {
    state.activeElevationBand =
      resolveRuntimeActiveElevationBand({
        state
      });
  }

  incrementLevelAwarenessRevision(
    runtime
  );

  return level;
}

/**
 * Increment the level-awareness revision.
 *
 * @param {object} runtime - Runtime owner/state.
 * @param {number|null} [builtAt=null] - Build timestamp.
 * @returns {number} New revision.
 */
export function incrementLevelAwarenessRevision(
  runtime,
  builtAt = null
) {
  const state =
    ensureLevelAwarenessRuntimeState(
      runtime
    );

  state.revision =
    normaliseNonNegativeIntegerForRuntime(
      state.revision
    ) +
    1;

  state.builtAt =
    normaliseNullableTimestampForDiagnostics(
      builtAt ??
      Date.now()
    );

  return state.revision;
}

/**
 * Create a plain diagnostic snapshot.
 *
 * @param {object} runtime - Runtime owner/state.
 * @returns {Readonly<object>} Frozen diagnostic snapshot.
 */
export function createLevelAwarenessDiagnosticSnapshot(
  runtime
) {
  const state =
    ensureLevelAwarenessRuntimeState(
      runtime
    );

  return Object.freeze({
    provider:
      state.provider,
    providerMode:
      state.providerMode,
    selectionMode:
      state.selectionMode,
    levelId:
      state.levelId,
    levelLabel:
      state.levelLabel,
    elevationBand:
      state.elevationBand,
    populationLevel:
      state.populationLevel,
    availableLevels:
      state.availableLevels,
    activeViewedLevel:
      state.activeViewedLevel,
    activeElevationBand:
      state.activeElevationBand,
    missingLevelId:
      state.missingLevelId,
    fallbackReason:
      state.fallbackReason,
    revision:
      state.revision,
    builtAt:
      state.builtAt
  });
}

function resolveRuntimeActiveElevationBand({
  state,
  explicitBand = null
}) {
  if (state?.activeViewedLevel?.elevationBand) {
    return normaliseRuntimeElevationBand(
      state.activeViewedLevel.elevationBand
    );
  }

  const provider =
    normaliseLevelProvider(
      state?.provider ??
      state?.levelProvider ??
      state?.populationLevel?.provider ??
      state?.populationLevel?.levelProvider
    );

  if (provider === CRITTER_LEVEL_PROVIDERS.BASE) {
    return normaliseRuntimeElevationBand(
      explicitBand ??
      state?.populationLevel?.elevationBand ??
      state?.elevationBand
    );
  }

  if (state?.populationLevel?.elevationBand) {
    return normaliseRuntimeElevationBand(
      state.populationLevel.elevationBand
    );
  }

  return normaliseRuntimeElevationBand(
    DEFAULT_FALLBACK_ACTIVE_ELEVATION_BAND
  );
}

function createBaseLevelSnapshot() {
  return Object.freeze({
    provider:
      CRITTER_LEVEL_PROVIDERS.BASE,
    levelProvider:
      CRITTER_LEVEL_PROVIDERS.BASE,
    levelId:
      BASE_CRITTER_LEVEL_ID,
    levelLabel:
      BASE_CRITTER_LEVEL_LABEL,
    elevationBand:
      createBasePointElevationBand()
  });
}

function normaliseAvailableLevels(
  value
) {
  const levels =
    Array.isArray(
      value
    )
      ? value
      : [];

  const byId =
    new Map();

  byId.set(
    BASE_CRITTER_LEVEL_ID,
    createBaseLevelSnapshot()
  );

  for (const level of levels) {
    const snapshot =
      normaliseOptionalLevelSnapshot(
        level
      );

    if (snapshot) {
      byId.set(
        snapshot.levelId,
        snapshot
      );
    }
  }

  return Object.freeze(
    Array.from(
      byId.values()
    )
  );
}

function normaliseOptionalLevelSnapshot(
  value
) {
  if (
    value === null ||
    value === undefined
  ) {
    return null;
  }

  return normaliseLevelSnapshot(
    value
  );
}

function normaliseLevelSnapshot(
  value
) {
  return Object.freeze({
    provider:
      normaliseLevelProvider(
        value?.provider ??
        value?.levelProvider
      ),
    levelProvider:
      normaliseLevelProvider(
        value?.provider ??
        value?.levelProvider
      ),
    levelId:
      normaliseLevelId(
        value?.levelId ??
        value?.id
      ),
    levelLabel:
      normaliseLevelLabel(
        value?.levelLabel ??
        value?.label ??
        value?.name
      ),
    elevationBand:
      normaliseRuntimeElevationBand(
        value?.elevationBand
      )
  });
}

function createBasePointElevationBand() {
  return Object.freeze({
    bottom:
      0,
    top:
      0
  });
}

function normaliseRuntimeElevationBand(
  value
) {
  const candidate =
    value &&
    typeof value === "object" &&
    !Array.isArray(
      value
    )
      ? value
      : {};

  const bottom =
    normaliseRuntimeElevationBoundary(
      candidate.bottom,
      0
    );

  const top =
    normaliseRuntimeElevationBoundary(
      candidate.top,
      bottom
    );

  return Object.freeze({
    bottom:
      Math.min(
        bottom,
        top
      ),
    top:
      Math.max(
        bottom,
        top
      )
  });
}

function normaliseRuntimeElevationBoundary(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  )
    ? numericValue
    : fallback;
}

function normaliseOptionalString(
  value
) {
  if (
    typeof value !== "string" ||
    value.trim().length === 0
  ) {
    return null;
  }

  return value.trim();
}
