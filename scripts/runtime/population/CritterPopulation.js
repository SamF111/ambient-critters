// scripts/runtime/population/CritterPopulation.js

import {
  createDiagnosticsSnapshot,
  freezeObjectArray,
  isPlainObjectCandidate,
  normaliseOptionalRuntimeIdentifier,
  resolvePopulationEnvironmentReference,
  resolvePopulationServicesReference
} from "../runtimeReferences.js";

/**
 * Purpose
 *
 * CritterPopulation is the runtime-owned object that groups one rendered local
 * population's identity, critter states, shared state, environment, and services.
 * Renderer population binding creates this owner for animation and behaviour
 * consumers. Sprite creation, species updates, Scene configuration resolution,
 * and Foundry document mutation belong to their respective subsystems.
 */

/**
 * Stable owner for one local rendered critter population.
 */
export class CritterPopulation {
  /**
   * @param {object} [options={}] - Population values.
   * @param {string|null} [options.id=null] - Stable population identifier.
   * @param {object|null} [options.type=null] - Registered CritterType.
   * @param {object|null} [options.preset=null] - Registered preset.
   * @param {object[]} [options.critters=[]] - Mutable critter state objects.
   * @param {object|null} [options.sharedState=null] - Shared population state.
   * @param {object|null} [options.environment=null] - Population environment.
   * @param {object|null} [options.services=null] - Population services.
   * @param {number} [options.requestedPopulation=0] - Requested count.
   * @param {number} [options.renderedPopulation=0] - Rendered count.
   */
  constructor(
    options = {}
  ) {
    const safeOptions =
      isPlainObjectCandidate(
        options
      )
        ? options
        : {};

    this.type =
      safeOptions.type ??
      safeOptions.critterType ??
      null;

    this.preset =
      safeOptions.preset ??
      null;

    this.configuration =
      safeOptions.configuration ??
      safeOptions.populationEntry ??
      null;

    // Web interactions/rendering must observe only fully attached, committed populations.
    this.renderCreationPending = safeOptions.renderCreationPending === true;

    this.populationEntry =
      this.configuration;

    this.populationLevel =
      safeOptions.populationLevel ??
      safeOptions.level ??
      null;

    this.renderPolicy =
      safeOptions.renderPolicy ??
      null;

    this.wallContextSnapshot =
      safeOptions.wallContextSnapshot ??
      null;

    this.id =
      resolvePopulationId(
        safeOptions.id ??
        safeOptions.populationId,
        this.preset
      );

    this.critters =
      freezeObjectArray(
        safeOptions.critters
      );

    this.sharedState =
      safeOptions.sharedState ??
      safeOptions.sharedPopulationState ??
      null;

    this.environment =
      resolvePopulationEnvironmentReference(
        safeOptions
      );

    this.services =
      resolvePopulationServicesReference(
        safeOptions
      );

    this.requestedPopulation =
      normaliseNonNegativeInteger(
        safeOptions.requestedPopulation
      );

    this.renderedPopulation =
      normaliseNonNegativeInteger(
        safeOptions.renderedPopulation ??
        this.critters.length
      );

    /**
     * Per-frame level visibility and simulation scheduling state. These fields
     * are declared before Object.seal() so the animation loop can update them
     * without adding loose runtime properties or rebuilding the population.
     */
    this.visibleByLevel =
      safeOptions.visibleByLevel !==
        false;

    this.simulationForeground =
      safeOptions.simulationForeground !==
        false;

    this.simulationSuppressionReason =
      normaliseOptionalRuntimeIdentifier(
        safeOptions.simulationSuppressionReason
      );

    this.levelVisibilityRelation =
      normaliseOptionalRuntimeIdentifier(
        safeOptions.levelVisibilityRelation
      ) ??
      "unrestricted";

    this.tokenMovementContext =
      safeOptions.tokenMovementContext ??
      null;

    this.backgroundSimulationElapsedMs =
      normaliseNonNegativeFiniteNumber(
        safeOptions.backgroundSimulationElapsedMs
      );

    this.frameSchedulingRevision =
      normaliseNullableNonNegativeFiniteNumber(
        safeOptions.frameSchedulingRevision
      );

    this.levelVisibilitySignature =
      normaliseOptionalRuntimeIdentifier(
        safeOptions.levelVisibilitySignature
      );

    this.timeSensitivityEnabled =
      safeOptions.timeSensitivityEnabled === true;

    this.timeSensitivitySource =
      normaliseOptionalRuntimeIdentifier(
        safeOptions.timeSensitivitySource
      );

    this.timeSensitivityHour24 =
      normaliseNullableNonNegativeFiniteNumber(
        safeOptions.timeSensitivityHour24
      );

    this.activityMultiplier =
      normaliseFiniteMultiplier(
        safeOptions.activityMultiplier,
        1
      );

    this.activeCritterCap =
      normaliseNonNegativeInteger(
        safeOptions.activeCritterCap ??
          this.renderedPopulation
      );

    this.timeSensitivitySuppressed =
      safeOptions.timeSensitivitySuppressed === true;

    this.timeSensitivityInactiveBehavior =
      normaliseOptionalRuntimeIdentifier(
        safeOptions.timeSensitivityInactiveBehavior
      ) ??
      "suppress";

    this.timeSensitivityInactiveFadeOutDurationMs =
      normaliseNonNegativeFiniteNumber(
        safeOptions.timeSensitivityInactiveFadeOutDurationMs
      );

    this.tokenMovementContextRevision =
      normaliseNullableNonNegativeFiniteNumber(
        safeOptions.tokenMovementContextRevision ??
        safeOptions.tokenMovementContext?.revision
      );

    Object.seal(
      this
    );
  }

  /**
   * Return the mutable critter state array for this population.
   *
   * @returns {ReadonlyArray<object>} Critter state objects.
   */
  getCritters() {
    return this.critters;
  }

  /**
   * Return shared population state.
   *
   * @returns {object|null} Shared state or null.
   */
  getSharedState() {
    return this.sharedState;
  }

  /**
   * Return this population's environment.
   *
   * @returns {object|null} Population environment or null.
   */
  getEnvironment() {
    return this.environment;
  }

  /**
   * Return this population's service collection.
   *
   * @returns {object|null} Population services or null.
   */
  getServices() {
    return this.services;
  }

  /**
   * Create an immutable frame scoped to this population.
   *
   * The frame owns fixed-step timing while this object owns population
   * capabilities. Resolving the two here prevents animation code from
   * rebuilding environment, service, level, and token context for every
   * individual critter.
   *
   * @param {object} baseFrame - Shared AmbientCrittersFrame.
   * @param {object} [overrides={}] - Timing or preset overrides.
   * @returns {object} Population-scoped frame.
   */
  createFrame(
    baseFrame,
    overrides = {}
  ) {
    if (
      typeof baseFrame?.forPopulation ===
        "function"
    ) {
      return baseFrame.forPopulation(
        this,
        overrides
      );
    }

    if (
      typeof baseFrame?.with !==
        "function"
    ) {
      throw new TypeError(
        "Ambient Critters | CritterPopulation.createFrame requires an AmbientCrittersFrame-compatible object."
      );
    }

    const safeOverrides =
      isPlainObjectCandidate(
        overrides
      )
        ? overrides
        : {};

    return baseFrame.with({
      population:
        this,
      environment:
        this.environment,
      services:
        this.services,
      preset:
        this.preset ??
        baseFrame.preset ??
        null,
      tokenMovementContext:
        this.tokenMovementContext ??
        baseFrame.tokenMovementContext ??
        null,
      populationLevel:
        this.populationLevel ??
        baseFrame.populationLevel ??
        null,
      populationVisibleByLevel:
        this.visibleByLevel !==
          false,
      simulationForeground:
        this.simulationForeground !==
          false,
      simulationSuppressionReason:
        this.simulationSuppressionReason,
      levelVisibilityRelation:
        this.levelVisibilityRelation,
      timeSensitivityEnabled:
        this.timeSensitivityEnabled,
      timeSensitivitySource:
        this.timeSensitivitySource,
      timeSensitivityHour24:
        this.timeSensitivityHour24,
      activityMultiplier:
        this.activityMultiplier,
      activeCritterCap:
        this.activeCritterCap,
      timeSensitivitySuppressed:
        this.timeSensitivitySuppressed,
      timeSensitivityInactiveBehavior:
        this.timeSensitivityInactiveBehavior,
      timeSensitivityInactiveFadeOutDurationMs:
        this.timeSensitivityInactiveFadeOutDurationMs,
      ...safeOverrides
    });
  }

  /**
   * Ask the registered critter type to update this population when supported.
   *
   * @param {object} frame - Frame timing/context object.
   * @returns {unknown} CritterType update result or false.
   */
  update(
    frame
  ) {
    if (
      typeof this.type?.updatePopulation !==
        "function"
    ) {
      return false;
    }

    return this.type.updatePopulation(
      this,
      frame
    );
  }

  /**
   * Attach the population service collection.
   *
   * Services are created after the first structural population owner in this
   * refactor sequence. This explicit setter keeps that wiring narrow
   * while the population object remains sealed against accidental new fields.
   *
   * @param {object|null} services - Service collection.
   * @returns {object|null} Attached services.
   */
  setServices(
    services
  ) {
    this.services =
      services ??
      null;

    return this.services;
  }

  /**
   * Store the current frame's level visibility, scheduling, and level-filtered
   * token movement context.
   *
   * @param {object} [state={}] - Scheduling state.
   * @returns {Readonly<object>} Stored scheduling snapshot.
   */
  setFrameSchedulingState(
    state = {}
  ) {
    const safeState =
      isPlainObjectCandidate(
        state
      )
        ? state
        : {};

    this.setLevelSchedulingState(
      safeState
    );

    if (
      Object.prototype.hasOwnProperty.call(
        safeState,
        "tokenMovementContext"
      ) ||
      Object.prototype.hasOwnProperty.call(
        safeState,
        "tokenMovementContextRevision"
      )
    ) {
      this.setTokenMovementContext(
        safeState.tokenMovementContext ??
        null,
        safeState.tokenMovementContextRevision ??
        safeState.tokenMovementContext?.revision ??
        null
      );
    }

    return this.getFrameSchedulingState();
  }

  /**
   * Store level-derived scheduling state only when its revision signature has
   * changed. Token movement updates can therefore refresh independently.
   *
   * @param {object} [state={}] - Level scheduling values.
   * @returns {boolean} Stored level visibility.
   */
  setLevelSchedulingState(
    state = {}
  ) {
    const safeState =
      isPlainObjectCandidate(
        state
      )
        ? state
        : {};

    if (
      Object.prototype.hasOwnProperty.call(
        safeState,
        "visibleByLevel"
      )
    ) {
      this.visibleByLevel =
        safeState.visibleByLevel !==
          false;
    }

    if (
      Object.prototype.hasOwnProperty.call(
        safeState,
        "simulationForeground"
      )
    ) {
      this.simulationForeground =
        safeState.simulationForeground !==
          false;
    }

    if (
      Object.prototype.hasOwnProperty.call(
        safeState,
        "simulationSuppressionReason"
      ) ||
      Object.prototype.hasOwnProperty.call(
        safeState,
        "suppressionReason"
      )
    ) {
      this.simulationSuppressionReason =
        normaliseOptionalRuntimeIdentifier(
          safeState.simulationSuppressionReason ??
          safeState.suppressionReason
        );
    }

    if (
      Object.prototype.hasOwnProperty.call(
        safeState,
        "levelVisibilityRelation"
      ) ||
      Object.prototype.hasOwnProperty.call(
        safeState,
        "relation"
      )
    ) {
      this.levelVisibilityRelation =
        normaliseOptionalRuntimeIdentifier(
          safeState.levelVisibilityRelation ??
          safeState.relation
        ) ??
        "unrestricted";
    }

    if (
      Object.prototype.hasOwnProperty.call(
        safeState,
        "frameSchedulingRevision"
      ) ||
      Object.prototype.hasOwnProperty.call(
        safeState,
        "levelRevision"
      )
    ) {
      this.frameSchedulingRevision =
        normaliseNullableNonNegativeFiniteNumber(
          safeState.frameSchedulingRevision ??
          safeState.levelRevision
        );
    }

    if (
      Object.prototype.hasOwnProperty.call(
        safeState,
        "levelVisibilitySignature"
      )
    ) {
      this.levelVisibilitySignature =
        normaliseOptionalRuntimeIdentifier(
          safeState.levelVisibilitySignature
        );
    }

    return this.visibleByLevel;
  }

  /**
   * Store one population-filtered token movement snapshot.
   *
   * @param {object|null} context - Filtered movement context.
   * @param {number|null} revision - Source movement revision.
   * @returns {object|null} Stored context.
   */
  setTokenMovementContext(
    context,
    revision = null
  ) {
    this.tokenMovementContext =
      context ??
      null;

    this.tokenMovementContextRevision =
      normaliseNullableNonNegativeFiniteNumber(
        revision ??
        context?.revision
      );

    return this.tokenMovementContext;
  }

  /**
   * Return the current population scheduling state.
   *
   * @returns {Readonly<object>} Scheduling snapshot.
   */
  getFrameSchedulingState() {
    return Object.freeze({
      visibleByLevel:
        this.visibleByLevel,

      simulationForeground:
        this.simulationForeground,

      simulationSuppressionReason:
        this.simulationSuppressionReason,

      levelVisibilityRelation:
        this.levelVisibilityRelation,

      timeSensitivityEnabled:
        this.timeSensitivityEnabled,

      timeSensitivitySource:
        this.timeSensitivitySource,

      timeSensitivityHour24:
        this.timeSensitivityHour24,

      activityMultiplier:
        this.activityMultiplier,

      activeCritterCap:
        this.activeCritterCap,

      timeSensitivitySuppressed:
        this.timeSensitivitySuppressed,

      timeSensitivityInactiveBehavior:
        this.timeSensitivityInactiveBehavior,

      timeSensitivityInactiveFadeOutDurationMs:
        this.timeSensitivityInactiveFadeOutDurationMs,

      backgroundSimulationElapsedMs:
        this.backgroundSimulationElapsedMs,

      frameSchedulingRevision:
        this.frameSchedulingRevision,

      levelVisibilitySignature:
        this.levelVisibilitySignature,

      tokenMovementContextRevision:
        this.tokenMovementContextRevision,

      tokenMovementSegmentCount:
        normaliseNonNegativeInteger(
          this.tokenMovementContext?.segmentCount
        )
    });
  }

  /**
   * Return serialisable population diagnostics.
   *
   * @returns {Readonly<object>} Population diagnostic snapshot.
   */
  getDiagnostics() {
    return Object.freeze({
      id:
        this.id,

      typeId:
        normaliseOptionalRuntimeIdentifier(
          this.type?.typeId ??
          this.preset?.typeId
        ),

      presetId:
        normaliseOptionalRuntimeIdentifier(
          this.preset?.id
        ),

      presetLabel:
        normaliseOptionalRuntimeIdentifier(
          this.preset?.label
        ),

      enabled:
        this.configuration?.enabled !==
          false,

      intensity:
        normaliseOptionalRuntimeIdentifier(
          this.configuration?.intensity
        ),

      level:
        createDiagnosticsSnapshot(
          this.populationLevel
        ) ??
        this.populationLevel ??
        null,

      renderPolicy:
        this.renderPolicy ??
        null,

      requestedPopulation:
        this.requestedPopulation,

      renderedPopulation:
        this.renderedPopulation,

      critterCount:
        this.critters.length,

      scheduling:
        this.getFrameSchedulingState(),

      visibleByLevel:
        this.visibleByLevel,

      simulationForeground:
        this.simulationForeground,

      simulationSuppressionReason:
        this.simulationSuppressionReason,

      timeSensitivity:
        Object.freeze({
          enabled:
            this.timeSensitivityEnabled,
          source:
            this.timeSensitivitySource,
          hour24:
            this.timeSensitivityHour24,
          activityMultiplier:
            this.activityMultiplier,
          activeCritterCap:
            this.activeCritterCap,
          suppressed:
            this.timeSensitivitySuppressed,
          inactiveBehavior:
            this.timeSensitivityInactiveBehavior,
          inactiveFadeOutDurationMs:
            this.timeSensitivityInactiveFadeOutDurationMs
        }),

      levelVisibilityRelation:
        this.levelVisibilityRelation,

      backgroundSimulationElapsedMs:
        this.backgroundSimulationElapsedMs,

      levelVisibilitySignature:
        this.levelVisibilitySignature,

      tokenMovementContextRevision:
        this.tokenMovementContextRevision,

      tokenMovementSegmentCount:
        normaliseNonNegativeInteger(
          this.tokenMovementContext?.segmentCount
        ),

      sharedState:
        createSharedStateDiagnostics(
          this.sharedState
        ),

      environment:
        createDiagnosticsSnapshot(
          this.environment
        ),

      services:
        createDiagnosticsSnapshot(
          this.services
        )
    });
  }
}

/**
 * Resolve a stable population identifier.
 *
 * @param {unknown} value - Candidate ID.
 * @param {object|null} preset - Active preset.
 * @returns {string} Stable population ID.
 */
function resolvePopulationId(
  value,
  preset
) {
  return (
    normaliseOptionalRuntimeIdentifier(
      value
    ) ??
    normaliseOptionalRuntimeIdentifier(
      preset?.populationId
    ) ??
    normaliseOptionalRuntimeIdentifier(
      preset?.id
    ) ??
    "active-population"
  );
}

/**
 * Normalise a non-negative integer.
 *
 * @param {unknown} value - Candidate number.
 * @returns {number} Safe non-negative integer.
 */
function normaliseNonNegativeInteger(
  value
) {
  const numericValue =
    Number(
      value ?? 0
    );

  return (
    Number.isInteger(
      numericValue
    ) &&
    numericValue >=
      0
  )
    ? numericValue
    : 0;
}

/**
 * Normalise a non-negative finite number.
 *
 * @param {unknown} value - Candidate number.
 * @returns {number} Safe non-negative finite number.
 */
function normaliseNonNegativeFiniteNumber(
  value
) {
  const numericValue =
    Number(
      value ?? 0
    );

  return Number.isFinite(
    numericValue
  ) &&
    numericValue >=
      0
    ? numericValue
    : 0;
}

/**
 * Normalise a finite multiplier.
 *
 * @param {unknown} value - Candidate number.
 * @param {number} fallback - Fallback multiplier.
 * @returns {number} Safe multiplier.
 */
function normaliseFiniteMultiplier(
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
    ? Math.min(
        1,
        Math.max(
          0,
          numericValue
        )
      )
    : fallback;
}

/**
 * Normalise an optional non-negative finite number.
 *
 * @param {unknown} value - Candidate number.
 * @returns {number|null} Safe number or null.
 */
function normaliseNullableNonNegativeFiniteNumber(
  value
) {
  if (
    value ===
      null ||
    value ===
      undefined
  ) {
    return null;
  }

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
 * Create a compact shared-state diagnostic snapshot.
 *
 * @param {object|null} sharedState - Shared population state.
 * @returns {Readonly<object>|null} Shared-state diagnostics or null.
 */
function createSharedStateDiagnostics(
  sharedState
) {
  if (
    !sharedState ||
    typeof sharedState !==
      "object"
  ) {
    return null;
  }

  return Object.freeze({
    trailCount:
      Array.isArray(
        sharedState.trails
      )
        ? sharedState.trails.length
        : 0,

    hasMovementState:
      Boolean(
        sharedState.movement &&
        typeof sharedState.movement ===
          "object"
      ),

    metadata:
      isPlainObjectCandidate(
        sharedState.metadata
      )
        ? createMetadataDiagnostics(
            sharedState.metadata
          )
        : null
  });
}

/**
 * Create compact metadata diagnostics without copying bulky arrays.
 *
 * @param {object} metadata - Shared-state metadata.
 * @returns {Readonly<object>} Compact metadata diagnostics.
 */
function createMetadataDiagnostics(
  metadata
) {
  const diagnostics = {};

  for (
    const [
      key,
      value
    ] of Object.entries(
      metadata
    )
  ) {
    if (
      Array.isArray(
        value
      )
    ) {
      diagnostics[`${key}Count`] =
        value.length;

      continue;
    }

    if (
      value ===
        null ||
      value ===
        undefined ||
      typeof value ===
        "string" ||
      typeof value ===
        "number" ||
      typeof value ===
        "boolean"
    ) {
      diagnostics[key] =
        value ?? null;
    }
  }

  return Object.freeze(
    diagnostics
  );
}
