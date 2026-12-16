// scripts/rendering/animation/tokenMovementSnapshot.js

import {recordWebTokenMovementSample, resetWebTokenMovements} from "../../webs/webTokenMovement.js";

import {
  BASE_CRITTER_LEVEL_ID,
  BASE_CRITTER_LEVEL_LABEL,
  CRITTER_LEVEL_PROVIDERS,
  MODULE_TITLE
} from "../../module/moduleConstants.js";

import {
  reportDiagnostic
} from "../../diagnostics/diagnosticReporter.js";

import {
  resolveTokenElevationBand
} from "../../spatial/levelAwareness.js";

import {
  isTokenThreatExempt
} from "../../config/tokenThreatConfiguration.js";

/**
 * Default token movement context options.
 *
 * The context is generic render-frame information. It is not cockroach-specific
 * and it does not decide which critter types care about moving tokens.
 * Species behaviour modules can consume the returned movement segments however
 * they choose.
 */
const DEFAULT_TOKEN_MOVEMENT_CONTEXT_OPTIONS =
  Object.freeze({
    impulseLifetimeMs:
      900,

    minimumMovementPx:
      1,

    snapMovementDistancePx:
      48,

    snapMovementSpeedPxPerSecond:
      1200,

    maximumStoredSegments:
      256
  });

/**
 * Runtime key used for private token movement tracking state.
 *
 * The state is stored on the Ambient Critters runtime object so it is naturally
 * cleared when the runtime is reinitialised. The state contains only plain
 * token position snapshots and recent movement segments. It does not store
 * Token documents, Token objects, PIXI sprites, or other Foundry objects.
 */
const TOKEN_MOVEMENT_STATE_KEY =
  "__ambientCrittersTokenMovementState";

/**
 * Runtime key used for the latest public token movement context.
 *
 * The private state and the public diagnostic snapshot intentionally use
 * separate keys. Debug overlays and species behaviour should read the public
 * context, while this helper owns the private previous-position cache.
 */
const TOKEN_MOVEMENT_CONTEXT_PUBLIC_KEY =
  "tokenMovementContext";

/**
 * Create or update the generic token movement context for one animation frame.
 *
 * This helper reads canvas token positions once per frame, compares them with
 * the positions seen on the previous call, records movement segments, expires
 * old movement impulses, and returns a plain immutable context object.
 *
 * Smooth drag movement and snap/grid movement are handled by the same model:
 * a token moved from its previous centre to its current centre. If Foundry or a
 * user setting disables smooth token dragging, the previous-to-current segment
 * still represents the snapped movement path for critter avoidance logic.
 *
 * This function deliberately does not interpret token movement as a threat.
 * Cockroaches, rats, birds, fish, or other critter types can decide whether a
 * movement segment matters to them.
 *
 * No Foundry documents are mutated by this helper.
 *
 * @param {object} runtime - Ambient Critters runtime object.
 * @param {object} [options={}] - Optional context options.
 * @param {number|null} [options.currentTime=null] - Frame timestamp in ms.
 * @param {number|null} [options.deltaMS=null] - Elapsed frame time in ms.
 * @param {number} [options.impulseLifetimeMs=900] - Segment lifetime in ms.
 * @param {number} [options.minimumMovementPx=1] - Movement threshold in px.
 * @param {number} [options.snapMovementDistancePx=48]
 *   Distance at which a movement segment is labelled snap-like.
 * @param {number} [options.snapMovementSpeedPxPerSecond=1200]
 *   Speed at which a movement segment is labelled snap-like.
 * @param {number} [options.maximumStoredSegments=256] - Segment cap.
 * @returns {Readonly<object>} Plain token movement context.
 */
export function updateTokenMovementContext(
  runtime,
  options = {}
) {
  const state =
    ensureTokenMovementState(
      runtime
    );

  const configuration =
    normaliseTokenMovementContextOptions(
      options
    );

  const currentTime =
    resolveTimestamp(
      configuration.currentTime,
      Date.now()
    );

  const measuredDeltaMS =
    state.sampledAt ===
      null
      ? null
      : Math.max(
          0,
          currentTime -
          state.sampledAt
        );

  const deltaMS =
    normaliseOptionalNonNegativeNumber(
      measuredDeltaMS ??
      configuration.deltaMS,
      null
    );

  const expiredSegmentCount =
    expireTokenMovementSegments(
      state,
      currentTime
    );

  let contextChanged =
    expiredSegmentCount >
      0;

  const tokenSnapshots =
    readCanvasTokenSnapshots();

  recordWebTokenMovementSample(runtime, tokenSnapshots, currentTime);

  const seenTokenIds =
    new Set();

  for (const snapshot of tokenSnapshots) {
    seenTokenIds.add(
      snapshot.tokenId
    );

    const previousSnapshot =
      state.previousTokenSnapshots.get(
        snapshot.tokenId
      ) ??
      null;

    const snapshotChanged =
      !previousSnapshot ||
      !areTokenSnapshotsEquivalent(
        previousSnapshot,
        snapshot
      );

    if (snapshotChanged) {
      contextChanged =
        true;
    }

    if (previousSnapshot) {
      const segment =
        createTokenMovementSegment({
          previousSnapshot,
          snapshot,
          currentTime,
          deltaMS,
          impulseLifetimeMs:
            configuration.impulseLifetimeMs,
          minimumMovementPx:
            configuration.minimumMovementPx,
          snapMovementDistancePx:
            configuration.snapMovementDistancePx,
          snapMovementSpeedPxPerSecond:
            configuration.snapMovementSpeedPxPerSecond
        });

      if (segment) {
        state.segments.push(
          segment
        );

        state.movedAt =
          currentTime;

        contextChanged =
          true;
      }
    }

    state.previousTokenSnapshots.set(
      snapshot.tokenId,
      snapshotChanged
        ? snapshot
        : previousSnapshot
    );
  }

  const removedTokenCount =
    removeMissingTokenSnapshots({
      state,
      seenTokenIds
    });

  const trimmedSegmentCount =
    trimStoredSegments({
      state,
      maximumStoredSegments:
        configuration.maximumStoredSegments
    });

  contextChanged =
    contextChanged ||
    removedTokenCount >
      0 ||
    trimmedSegmentCount >
      0 ||
    (
      state.segments.length >
        0 &&
      state.sampledAt !==
        currentTime
    );

  state.sampledAt =
    currentTime;

  if (contextChanged) {
    state.revision +=
      1;
  }

  const publicContext =
    createPublicTokenMovementContext({
      state,
      currentTime
    });

  assignPublicTokenMovementContext(
    runtime,
    publicContext
  );

  return publicContext;
}

/**
 * Return the most recent token movement context without reading canvas tokens.
 *
 * This is useful for diagnostics and for callers that need a stable plain
 * snapshot after another layer has already called updateTokenMovementContext()
 * during the current frame.
 *
 * @param {object} runtime - Ambient Critters runtime object.
 * @param {object} [options={}] - Optional snapshot options.
 * @param {number|null} [options.currentTime=null] - Current timestamp in ms.
 * @returns {Readonly<object>} Plain token movement context.
 */
export function getTokenMovementContext(
  runtime,
  options = {}
) {
  const state =
    ensureTokenMovementState(
      runtime
    );

  const currentTime =
    resolveTimestamp(
      options?.currentTime,
      Date.now()
    );

  const expiredSegmentCount =
    expireTokenMovementSegments(
      state,
      currentTime
    );

  if (expiredSegmentCount > 0) {
    state.revision +=
      1;
  }

  const publicContext =
    createPublicTokenMovementContext({
      state,
      currentTime
    });

  assignPublicTokenMovementContext(
    runtime,
    publicContext
  );

  return publicContext;
}

/**
 * Clear token movement tracking state.
 *
 * Call this on Scene changes, canvas teardown, or diagnostic reset if needed.
 * It prevents movement segments from one Scene being reused by another Scene.
 *
 * @param {object} runtime - Ambient Critters runtime object.
 */
export function resetTokenMovementContext(
  runtime
) {
  resetWebTokenMovements(runtime);
  const state =
    ensureTokenMovementState(
      runtime
    );

  state.previousTokenSnapshots.clear();
  state.segments.length =
    0;
  state.movedAt =
    null;

  state.sampledAt =
    null;

  state.revision +=
    1;

  assignPublicTokenMovementContext(
    runtime,
    createPublicTokenMovementContext({
      state,
      currentTime:
        Date.now()
    })
  );
}

/**
 * Create the mutable private token movement state.
 *
 * The private state contains only plain snapshots. It does not retain Foundry
 * Token objects, TokenDocuments, Actors, PIXI containers, or sprites.
 *
 * @returns {object} Mutable private state.
 */
function createTokenMovementState() {
  return {
    previousTokenSnapshots:
      new Map(),

    segments:
      [],

    movedAt:
      null,

    sampledAt:
      null,

    revision:
      0
  };
}

/**
 * Store the latest public token movement context on the runtime.
 *
 * The assigned value is a plain immutable snapshot. It is intentionally
 * separate from the private previous-token-position cache so debug overlays can
 * read runtime.tokenMovementContext safely without disturbing tracking state.
 *
 * @param {object} runtime - Ambient Critters runtime object.
 * @param {Readonly<object>} publicContext - Public movement context.
 */
function assignPublicTokenMovementContext(
  runtime,
  publicContext
) {
  Object.defineProperty(
    runtime,
    TOKEN_MOVEMENT_CONTEXT_PUBLIC_KEY,
    {
      value:
        publicContext,

      enumerable:
        true,

      configurable:
        true,

      writable:
        true
    }
  );
}

/**
 * Ensure that runtime has a token movement state object.
 *
 * @param {object} runtime - Ambient Critters runtime object.
 * @returns {object} Mutable private token movement state.
 */
function ensureTokenMovementState(
  runtime
) {
  if (
    !runtime ||
    typeof runtime !==
      "object"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | A runtime object is required for token movement context.`
    );
  }

  const existingState =
    runtime[TOKEN_MOVEMENT_STATE_KEY];

  if (
    isTokenMovementState(
      existingState
    )
  ) {
    existingState.revision =
      normaliseNonNegativeInteger(
        existingState.revision,
        0
      );

    existingState.sampledAt =
      normaliseOptionalNonNegativeNumber(
        existingState.sampledAt,
        null
      );

    return existingState;
  }

  const state =
    createTokenMovementState();

  Object.defineProperty(
    runtime,
    TOKEN_MOVEMENT_STATE_KEY,
    {
      value:
        state,

      enumerable:
        false,

      configurable:
        true,

      writable:
        true
    }
  );

  return state;
}

/**
 * Determine whether a value looks like private token movement state.
 *
 * @param {unknown} value - Candidate state.
 * @returns {boolean} True when the value is usable state.
 */
function isTokenMovementState(
  value
) {
  return Boolean(
    value &&
    typeof value ===
      "object" &&
    value.previousTokenSnapshots instanceof Map &&
    Array.isArray(
      value.segments
    )
  );
}

/**
 * Read the current canvas token positions into plain snapshots.
 *
 * This function is the only place in the helper that touches Foundry canvas
 * token objects. The returned snapshots contain only serialisable data needed
 * by behaviour modules.
 *
 * @returns {object[]} Plain token snapshots.
 */
function readCanvasTokenSnapshots() {
  const tokenObjects =
    resolveCanvasTokenObjects();

  const snapshots = [];

  for (const tokenObject of tokenObjects) {
    const snapshot =
      createTokenSnapshot(
        tokenObject
      );

    if (snapshot) {
      snapshots.push(
        snapshot
      );
    }
  }

  return snapshots;
}

/**
 * Resolve current canvas token objects as a plain array.
 *
 * @returns {object[]} Canvas token objects or an empty array.
 */
function resolveCanvasTokenObjects() {
  const placeables =
    globalThis.canvas?.tokens?.placeables;

  if (
    Array.isArray(
      placeables
    )
  ) {
    return placeables;
  }

  const controlled =
    globalThis.canvas?.tokens?.controlled;

  if (
    Array.isArray(
      controlled
    )
  ) {
    return controlled;
  }

  return [];
}

/**
 * Create one plain token snapshot.
 *
 * @param {object} tokenObject - Foundry canvas Token object.
 * @returns {object|null} Plain token snapshot or null.
 */
function createTokenSnapshot(
  tokenObject
) {
  if (
    !tokenObject ||
    typeof tokenObject !==
      "object"
  ) {
    return null;
  }

  const tokenId =
    normaliseTokenIdentifier(
      tokenObject.id ??
      tokenObject.document?.id
    );

  if (!tokenId) {
    return null;
  }

  const center =
    resolveTokenCenter(
      tokenObject
    );

  if (!center) {
    return null;
  }

  const radiusPx =
    resolveTokenRadiusPx(
      tokenObject,
      center
    );

  const levelMetadata =
    resolveTokenLevelMetadata(
      tokenObject
    );

  return Object.freeze({
    tokenId,

    tokenName:
      resolveTokenName(
        tokenObject,
        tokenId
      ),

    centerX:
      center.x,

    centerY:
      center.y,

    radiusPx,

    hidden:
      resolveTokenHidden(
        tokenObject
      ),

    threatExempt:
      resolveTokenThreatExempt(
        tokenObject
      ),

    levelProvider:
      levelMetadata.levelProvider,

    levelId:
      levelMetadata.levelId,

    levelLabel:
      levelMetadata.levelLabel,

    elevationBand:
      levelMetadata.elevationBand,

    tokenLevel:
      levelMetadata
  });
}


/**
 * Resolve plain level metadata for one token snapshot.
 *
 * @param {object} tokenObject - Canvas Token object.
 * @returns {Readonly<object>} Token level metadata.
 */
function resolveTokenLevelMetadata(
  tokenObject
) {
  const elevationBand =
    normaliseTokenElevationBand(
      resolveTokenElevationBand(
        tokenObject?.document ??
        tokenObject
      )
    );

  return Object.freeze({
    provider:
      CRITTER_LEVEL_PROVIDERS.BASE,
    levelProvider:
      CRITTER_LEVEL_PROVIDERS.BASE,
    levelId:
      BASE_CRITTER_LEVEL_ID,
    levelLabel:
      BASE_CRITTER_LEVEL_LABEL,
    elevationBand
  });
}

/**
 * @param {unknown} value - Candidate elevation band.
 * @returns {Readonly<object>} Safe elevation band.
 */
function normaliseTokenElevationBand(
  value
) {
  const candidate =
    value &&
    typeof value ===
      "object" &&
    !Array.isArray(
      value
    )
      ? value
      : {};

  const bottom =
    normaliseTokenElevationBoundary(
      candidate.bottom,
      0
    );

  const top =
    normaliseTokenElevationBoundary(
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

function normaliseTokenElevationBoundary(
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

/**
 * Resolve a readable token name for debug display.
 *
 * The returned value is plain text only. The helper does not retain the Token,
 * TokenDocument, or Actor objects used to derive it.
 *
 * @param {object} tokenObject - Foundry canvas Token object.
 * @param {string} fallback - Fallback token identifier.
 * @returns {string} Token display name.
 */
function resolveTokenName(
  tokenObject,
  fallback
) {
  const candidateValues = [
    tokenObject.name,
    tokenObject.document?.name,
    tokenObject.actor?.name,
    tokenObject.document?.actor?.name,
    tokenObject.document?.actorName,
    fallback
  ];

  for (
    const candidateValue of
    candidateValues
  ) {
    if (
      typeof candidateValue !==
        "string"
    ) {
      continue;
    }

    const normalisedValue =
      candidateValue.trim();

    if (
      normalisedValue.length >
        0
    ) {
      return normalisedValue;
    }
  }

  return fallback;
}

/**
 * Resolve the centre of one token in Scene pixel coordinates.
 *
 * @param {object} tokenObject - Foundry canvas Token object.
 * @returns {{x:number,y:number}|null} Token centre or null.
 */
function resolveTokenCenter(
  tokenObject
) {
  const directCenter =
    tokenObject.center;

  const directX =
    Number(
      directCenter?.x
    );

  const directY =
    Number(
      directCenter?.y
    );

  if (
    Number.isFinite(
      directX
    ) &&
    Number.isFinite(
      directY
    )
  ) {
    return {
      x:
        directX,

      y:
        directY
    };
  }

  const x =
    Number(
      tokenObject.x ??
      tokenObject.document?.x
    );

  const y =
    Number(
      tokenObject.y ??
      tokenObject.document?.y
    );

  const widthPx =
    resolveTokenWidthPx(
      tokenObject
    );

  const heightPx =
    resolveTokenHeightPx(
      tokenObject
    );

  if (
    Number.isFinite(
      x
    ) &&
    Number.isFinite(
      y
    ) &&
    Number.isFinite(
      widthPx
    ) &&
    Number.isFinite(
      heightPx
    )
  ) {
    return {
      x:
        x +
        widthPx /
          2,

      y:
        y +
        heightPx /
          2
    };
  }

  return null;
}

/**
 * Resolve an approximate token radius in Scene pixels.
 *
 * The radius is used by species behaviour as context. It is deliberately not a
 * collision rule by itself.
 *
 * @param {object} tokenObject - Foundry canvas Token object.
 * @param {object} center - Resolved token centre.
 * @returns {number} Approximate token radius in pixels.
 */
function resolveTokenRadiusPx(
  tokenObject,
  center
) {
  void center;

  const widthPx =
    resolveTokenWidthPx(
      tokenObject
    );

  const heightPx =
    resolveTokenHeightPx(
      tokenObject
    );

  const radius =
    Math.max(
      widthPx,
      heightPx
    ) /
    2;

  if (
    Number.isFinite(
      radius
    ) &&
    radius >
      0
  ) {
    return radius;
  }

  return 0;
}

/**
 * Resolve token width in Scene pixels.
 *
 * @param {object} tokenObject - Foundry canvas Token object.
 * @returns {number} Width in pixels.
 */
function resolveTokenWidthPx(
  tokenObject
) {
  const directWidth =
    Number(
      tokenObject.w ??
      tokenObject.width
    );

  if (
    Number.isFinite(
      directWidth
    ) &&
    directWidth >
      0
  ) {
    return directWidth;
  }

  const gridSize =
    resolveCanvasGridSize();

  const documentWidth =
    Number(
      tokenObject.document?.width
    );

  if (
    Number.isFinite(
      documentWidth
    ) &&
    documentWidth >
      0
  ) {
    return documentWidth *
      gridSize;
  }

  return gridSize;
}

/**
 * Resolve token height in Scene pixels.
 *
 * @param {object} tokenObject - Foundry canvas Token object.
 * @returns {number} Height in pixels.
 */
function resolveTokenHeightPx(
  tokenObject
) {
  const directHeight =
    Number(
      tokenObject.h ??
      tokenObject.height
    );

  if (
    Number.isFinite(
      directHeight
    ) &&
    directHeight >
      0
  ) {
    return directHeight;
  }

  const gridSize =
    resolveCanvasGridSize();

  const documentHeight =
    Number(
      tokenObject.document?.height
    );

  if (
    Number.isFinite(
      documentHeight
    ) &&
    documentHeight >
      0
  ) {
    return documentHeight *
      gridSize;
  }

  return gridSize;
}

/**
 * Resolve the canvas grid size.
 *
 * @returns {number} Grid size in pixels or 100 fallback.
 */
function resolveCanvasGridSize() {
  const candidates = [
    globalThis.canvas?.grid?.size,
    globalThis.canvas?.dimensions?.size,
    globalThis.canvas?.scene?.grid?.size
  ];

  for (const candidate of candidates) {
    const numericValue =
      Number(
        candidate
      );

    if (
      Number.isFinite(
        numericValue
      ) &&
      numericValue >
        0
    ) {
      return numericValue;
    }
  }

  return 100;
}

/**
 * Resolve whether one token is hidden.
 *
 * @param {object} tokenObject - Foundry canvas Token object.
 * @returns {boolean} True when hidden.
 */
function resolveTokenHidden(
  tokenObject
) {
  return Boolean(
    tokenObject.document?.hidden ??
    tokenObject.hidden ??
    false
  );
}

/**
 * Resolve whether one token should be omitted from threat-oriented contexts.
 *
 * Token flag validation remains strict in tokenThreatConfiguration.js. The
 * animation sampler is deliberately tolerant so one malformed flag does not
 * break token movement tracking for the entire Scene.
 *
 * @param {object} tokenObject - Foundry canvas Token object.
 * @returns {boolean} True when critters should ignore this token as a threat.
 */
function resolveTokenThreatExempt(
  tokenObject
) {
  try {
    return isTokenThreatExempt(
      tokenObject.document ??
      tokenObject
    );
  } catch (error) {
    reportDiagnostic({
      code:
        "rendering.token-movement.threat-configuration-invalid",
      severity:
        "warn",
      message:
        "Token threat configuration could not be resolved; treating token as a threat.",
      context: {
        tokenId:
          tokenObject?.document?.id ??
          tokenObject?.id ??
          null,
        sceneId:
          tokenObject?.document?.parent?.id ??
          tokenObject?.document?.scene?.id ??
          null
      },
      nextAction:
        "Inspect the Token threat flag data and reset it if it is malformed.",
      error
    });

    return false;
  }
}

/**
 * Determine whether two plain token snapshots expose the same behaviour data.
 *
 * Sampling timestamps are deliberately excluded. The public context may be
 * refreshed for diagnostics without invalidating every population when token
 * geometry, threat metadata, and level membership are unchanged.
 *
 * @param {object|null} first - Previous token snapshot.
 * @param {object|null} second - Current token snapshot.
 * @returns {boolean} True when the snapshots are behaviour-equivalent.
 */
function areTokenSnapshotsEquivalent(
  first,
  second
) {
  return Boolean(
    first &&
    second &&
    first.tokenId ===
      second.tokenId &&
    first.tokenName ===
      second.tokenName &&
    first.centerX ===
      second.centerX &&
    first.centerY ===
      second.centerY &&
    first.radiusPx ===
      second.radiusPx &&
    first.hidden ===
      second.hidden &&
    first.threatExempt ===
      second.threatExempt &&
    first.levelProvider ===
      second.levelProvider &&
    first.levelId ===
      second.levelId &&
    first.levelLabel ===
      second.levelLabel &&
    Number(
      first.elevationBand?.bottom
    ) ===
      Number(
        second.elevationBand?.bottom
      ) &&
    Number(
      first.elevationBand?.top
    ) ===
      Number(
        second.elevationBand?.top
      )
  );
}

/**
 * Create a recent token movement segment from two snapshots.
 *
 * @param {object} options - Segment creation values.
 * @returns {Readonly<object>|null} Segment or null.
 */
function createTokenMovementSegment({
  previousSnapshot,
  snapshot,
  currentTime,
  deltaMS,
  impulseLifetimeMs,
  minimumMovementPx,
  snapMovementDistancePx,
  snapMovementSpeedPxPerSecond
}) {
  const deltaX =
    snapshot.centerX -
    previousSnapshot.centerX;

  const deltaY =
    snapshot.centerY -
    previousSnapshot.centerY;

  const distancePx =
    Math.hypot(
      deltaX,
      deltaY
    );

  if (
    !Number.isFinite(
      distancePx
    ) ||
    distancePx <
      minimumMovementPx
  ) {
    return null;
  }

  const safeDeltaMS =
    normalisePositiveNumber(
      deltaMS,
      16.6667
    );

  const speedPxPerSecond =
    distancePx /
    (
      safeDeltaMS /
      1000
    );

  const movementClassification =
    classifyTokenMovement({
      distancePx,
      speedPxPerSecond,
      snapMovementDistancePx,
      snapMovementSpeedPxPerSecond
    });

  return Object.freeze({
    tokenId:
      snapshot.tokenId,

    tokenName:
      snapshot.tokenName,

    previousTokenName:
      previousSnapshot.tokenName ??
      snapshot.tokenName,

    centerX:
      snapshot.centerX,

    centerY:
      snapshot.centerY,

    previousCenterX:
      previousSnapshot.centerX,

    previousCenterY:
      previousSnapshot.centerY,

    deltaX,

    deltaY,

    distancePx,

    speedPxPerSecond,

    movementType:
      movementClassification.movementType,

    movementClassification:
      movementClassification.movementType,

    snap:
      movementClassification.snap,

    smooth:
      movementClassification.smooth,

    isSnapMovement:
      movementClassification.snap,

    isSmoothMovement:
      movementClassification.smooth,

    impulseLifetimeMs,

    radiusPx:
      snapshot.radiusPx,

    hidden:
      snapshot.hidden,

    threatExempt:
      snapshot.threatExempt ===
      true,

    levelProvider:
      snapshot.levelProvider,

    levelId:
      snapshot.levelId,

    levelLabel:
      snapshot.levelLabel,

    elevationBand:
      snapshot.elevationBand,

    tokenLevel:
      snapshot.tokenLevel,

    previousLevelProvider:
      previousSnapshot.levelProvider,

    previousLevelId:
      previousSnapshot.levelId,

    previousLevelLabel:
      previousSnapshot.levelLabel,

    previousElevationBand:
      previousSnapshot.elevationBand,

    movedAt:
      currentTime,

    expiresAt:
      currentTime +
      impulseLifetimeMs
  });
}

/**
 * Classify one token movement segment as smooth or snap-like.
 *
 * This is debug information only. Species behaviour should still use the raw
 * segment geometry, distance, speed, and timestamps when making decisions.
 *
 * @param {object} options - Classification values.
 * @returns {Readonly<object>} Movement classification.
 */
function classifyTokenMovement({
  distancePx,
  speedPxPerSecond,
  snapMovementDistancePx,
  snapMovementSpeedPxPerSecond
}) {
  const distanceThreshold =
    normalisePositiveNumber(
      snapMovementDistancePx,
      DEFAULT_TOKEN_MOVEMENT_CONTEXT_OPTIONS.snapMovementDistancePx
    );

  const speedThreshold =
    normalisePositiveNumber(
      snapMovementSpeedPxPerSecond,
      DEFAULT_TOKEN_MOVEMENT_CONTEXT_OPTIONS.snapMovementSpeedPxPerSecond
    );

  const snap =
    distancePx >=
      distanceThreshold ||
    speedPxPerSecond >=
      speedThreshold;

  return Object.freeze({
    movementType:
      snap
        ? "snap"
        : "smooth",

    snap,

    smooth:
      !snap
  });
}

/**
 * Expire old movement segments.
 *
 * @param {object} state - Private token movement state.
 * @param {number} currentTime - Current timestamp.
 */
function expireTokenMovementSegments(
  state,
  currentTime
) {
  if (
    state.segments.length ===
      0
  ) {
    return 0;
  }

  let writeIndex =
    0;

  for (
    let readIndex = 0;
    readIndex <
      state.segments.length;
    readIndex +=
      1
  ) {
    const segment =
      state.segments[
        readIndex
      ];

    const expiresAt =
      Number(
        segment?.expiresAt
      );

    if (
      !Number.isFinite(
        expiresAt
      ) ||
      expiresAt <=
        currentTime
    ) {
      continue;
    }

    state.segments[
      writeIndex
    ] =
      segment;

    writeIndex +=
      1;
  }

  const expiredCount =
    state.segments.length -
    writeIndex;

  if (expiredCount >
    0) {
    state.segments.length =
      writeIndex;
  }

  return expiredCount;
}

/**
 * Remove previous snapshots for tokens that are no longer on the canvas.
 *
 * @param {object} options - Removal options.
 */
function removeMissingTokenSnapshots({
  state,
  seenTokenIds
}) {
  let removedCount =
    0;

  for (const tokenId of state.previousTokenSnapshots.keys()) {
    if (
      !seenTokenIds.has(
        tokenId
      )
    ) {
      state.previousTokenSnapshots.delete(
        tokenId
      );

      removedCount +=
        1;
    }
  }

  return removedCount;
}

/**
 * Trim old stored segments when the segment list exceeds its cap.
 *
 * @param {object} options - Trim options.
 */
function trimStoredSegments({
  state,
  maximumStoredSegments
}) {
  if (
    state.segments.length <=
      maximumStoredSegments
  ) {
    return 0;
  }

  const trimmedCount =
    state.segments.length -
    maximumStoredSegments;

  state.segments.splice(
    0,
    trimmedCount
  );

  return trimmedCount;
}

/**
 * Create the immutable public token movement context.
 *
 * @param {object} options - Context values.
 * @returns {Readonly<object>} Public context.
 */
function createPublicTokenMovementContext({
  state,
  currentTime
}) {
  const tokenSnapshots =
    Array.from(
      state.previousTokenSnapshots.values()
    );

  const currentTokenById =
    new Map(
      tokenSnapshots.map(
        (snapshot) => [
          snapshot.tokenId,
          snapshot
        ]
      )
    );

  const segments =
    state.segments.filter(
      (segment) =>
        !isTokenMovementSegmentThreatExempt(
          segment,
          currentTokenById
        )
    ).map(
      (segment) =>
        cloneTokenMovementSegment(
          segment,
          currentTime
        )
    );

  const tokens =
    tokenSnapshots.filter(
      (snapshot) =>
        snapshot.threatExempt !==
        true
    );

  return Object.freeze({
    revision:
      normaliseNonNegativeInteger(
        state.revision,
        0
      ),

    sampledAt:
      normaliseOptionalNonNegativeNumber(
        state.sampledAt,
        null
      ),

    movedAt:
      state.movedAt,

    currentTime,

    segmentCount:
      segments.length,

    tokenCount:
      tokens.length,

    movingTokenIds:
      Object.freeze(
        Array.from(
          new Set(
            segments.map(
              (segment) =>
                segment.tokenId
            )
          )
        )
      ),

    movingTokenNames:
      Object.freeze(
        Array.from(
          new Set(
            segments.map(
              (segment) =>
                segment.tokenName
            )
          )
        )
      ),

    segments:
      Object.freeze(
        segments
      ),

    tokens:
      Object.freeze(
        tokens
      )
  });
}

/**
 * Clone one token movement segment as a frozen plain object.
 *
 * @param {object} segment - Stored segment.
 * @returns {Readonly<object>} Public segment clone.
 */
function cloneTokenMovementSegment(
  segment,
  currentTime
) {
  const segmentAgeMs =
    Math.max(
      0,
      resolveFiniteNumber(
        currentTime,
        0
      ) -
        resolveFiniteNumber(
          segment.movedAt,
          0
        )
    );

  const remainingImpulseMs =
    Math.max(
      0,
      resolveFiniteNumber(
        segment.expiresAt,
        0
      ) -
        resolveFiniteNumber(
          currentTime,
          0
        )
    );

  return Object.freeze({
    tokenId:
      segment.tokenId,

    tokenName:
      segment.tokenName,

    previousTokenName:
      segment.previousTokenName,

    centerX:
      segment.centerX,

    centerY:
      segment.centerY,

    currentCenter:
      Object.freeze({
        x:
          segment.centerX,

        y:
          segment.centerY
      }),

    previousCenterX:
      segment.previousCenterX,

    previousCenterY:
      segment.previousCenterY,

    previousCenter:
      Object.freeze({
        x:
          segment.previousCenterX,

        y:
          segment.previousCenterY
      }),

    deltaX:
      segment.deltaX,

    deltaY:
      segment.deltaY,

    distancePx:
      segment.distancePx,

    speedPxPerSecond:
      segment.speedPxPerSecond,

    movementType:
      segment.movementType,

    movementClassification:
      segment.movementClassification,

    snap:
      segment.snap,

    smooth:
      segment.smooth,

    isSnapMovement:
      segment.isSnapMovement,

    isSmoothMovement:
      segment.isSmoothMovement,

    impulseLifetimeMs:
      segment.impulseLifetimeMs,

    segmentAgeMs,

    remainingImpulseMs,

    radiusPx:
      segment.radiusPx,

    hidden:
      segment.hidden,

    threatExempt:
      segment.threatExempt ===
      true,

    levelProvider:
      segment.levelProvider ??
      CRITTER_LEVEL_PROVIDERS.BASE,

    levelId:
      segment.levelId ??
      BASE_CRITTER_LEVEL_ID,

    levelLabel:
      segment.levelLabel ??
      BASE_CRITTER_LEVEL_LABEL,

    elevationBand:
      normaliseTokenElevationBand(
        segment.elevationBand
      ),

    tokenLevel:
      Object.freeze({
        provider:
          segment.levelProvider ??
          CRITTER_LEVEL_PROVIDERS.BASE,
        levelProvider:
          segment.levelProvider ??
          CRITTER_LEVEL_PROVIDERS.BASE,
        levelId:
          segment.levelId ??
          BASE_CRITTER_LEVEL_ID,
        levelLabel:
          segment.levelLabel ??
          BASE_CRITTER_LEVEL_LABEL,
        elevationBand:
          normaliseTokenElevationBand(
            segment.elevationBand
          )
      }),

    previousLevelProvider:
      segment.previousLevelProvider ??
      CRITTER_LEVEL_PROVIDERS.BASE,

    previousLevelId:
      segment.previousLevelId ??
      BASE_CRITTER_LEVEL_ID,

    previousLevelLabel:
      segment.previousLevelLabel ??
      BASE_CRITTER_LEVEL_LABEL,

    previousElevationBand:
      normaliseTokenElevationBand(
        segment.previousElevationBand
      ),

    movedAt:
      segment.movedAt,

    expiresAt:
      segment.expiresAt
  });
}

function isTokenMovementSegmentThreatExempt(
  segment,
  currentTokenById
) {
  if (
    segment?.threatExempt ===
      true
  ) {
    return true;
  }

  const currentToken =
    currentTokenById.get(
      segment?.tokenId
    );

  return currentToken?.threatExempt ===
    true;
}

/**
 * Normalise context options.
 *
 * @param {object} options - Candidate options.
 * @returns {Readonly<object>} Normalised options.
 */
function normaliseTokenMovementContextOptions(
  options
) {
  const candidate =
    options &&
    typeof options ===
      "object"
      ? options
      : {};

  return Object.freeze({
    currentTime:
      candidate.currentTime ??
      null,

    deltaMS:
      candidate.deltaMS ??
      null,

    impulseLifetimeMs:
      normalisePositiveNumber(
        candidate.impulseLifetimeMs,
        DEFAULT_TOKEN_MOVEMENT_CONTEXT_OPTIONS.impulseLifetimeMs
      ),

    minimumMovementPx:
      normaliseNonNegativeNumber(
        candidate.minimumMovementPx,
        DEFAULT_TOKEN_MOVEMENT_CONTEXT_OPTIONS.minimumMovementPx
      ),

    snapMovementDistancePx:
      normalisePositiveNumber(
        candidate.snapMovementDistancePx,
        DEFAULT_TOKEN_MOVEMENT_CONTEXT_OPTIONS.snapMovementDistancePx
      ),

    snapMovementSpeedPxPerSecond:
      normalisePositiveNumber(
        candidate.snapMovementSpeedPxPerSecond,
        DEFAULT_TOKEN_MOVEMENT_CONTEXT_OPTIONS.snapMovementSpeedPxPerSecond
      ),

    maximumStoredSegments:
      normalisePositiveInteger(
        candidate.maximumStoredSegments,
        DEFAULT_TOKEN_MOVEMENT_CONTEXT_OPTIONS.maximumStoredSegments
      )
  });
}

/**
 * Normalise an optional token identifier.
 *
 * @param {unknown} value - Candidate identifier.
 * @returns {string|null} Identifier or null.
 */
function normaliseTokenIdentifier(
  value
) {
  if (
    typeof value !==
      "string"
  ) {
    return null;
  }

  const identifier =
    value.trim();

  return identifier.length >
    0
    ? identifier
    : null;
}

/**
 * Resolve a timestamp.
 *
 * @param {unknown} value - Candidate timestamp.
 * @param {number} fallback - Fallback timestamp.
 * @returns {number} Timestamp.
 */
function resolveTimestamp(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  if (
    Number.isFinite(
      numericValue
    ) &&
    numericValue >=
      0
  ) {
    return numericValue;
  }

  return fallback;
}

/**
 * Resolve a finite number with fallback.
 *
 * @param {unknown} value - Candidate number.
 * @param {number} fallback - Fallback value.
 * @returns {number} Finite number.
 */
function resolveFiniteNumber(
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

/**
 * Normalise a positive finite number.
 *
 * @param {unknown} value - Candidate value.
 * @param {number} fallback - Fallback value.
 * @returns {number} Positive finite number.
 */
function normalisePositiveNumber(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  if (
    Number.isFinite(
      numericValue
    ) &&
    numericValue >
      0
  ) {
    return numericValue;
  }

  return fallback;
}

/**
 * Normalise a non-negative finite number.
 *
 * @param {unknown} value - Candidate value.
 * @param {number} fallback - Fallback value.
 * @returns {number} Non-negative finite number.
 */
function normaliseNonNegativeNumber(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  if (
    Number.isFinite(
      numericValue
    ) &&
    numericValue >=
      0
  ) {
    return numericValue;
  }

  return fallback;
}

/**
 * Normalise an optional non-negative finite number.
 *
 * @param {unknown} value - Candidate value.
 * @param {number|null} fallback - Fallback value.
 * @returns {number|null} Non-negative finite number or fallback.
 */
function normaliseOptionalNonNegativeNumber(
  value,
  fallback
) {
  if (
    value ===
      null ||
    value ===
      undefined
  ) {
    return fallback;
  }

  return normaliseNonNegativeNumber(
    value,
    fallback
  );
}

/**
 * Normalise a non-negative integer.
 *
 * @param {unknown} value - Candidate value.
 * @param {number} fallback - Fallback value.
 * @returns {number} Non-negative integer.
 */
function normaliseNonNegativeInteger(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  return Number.isInteger(
    numericValue
  ) &&
    numericValue >=
      0
    ? numericValue
    : fallback;
}

/**
 * Normalise a positive integer.
 *
 * @param {unknown} value - Candidate value.
 * @param {number} fallback - Fallback value.
 * @returns {number} Positive integer.
 */
function normalisePositiveInteger(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  if (
    Number.isInteger(
      numericValue
    ) &&
    numericValue >
      0
  ) {
    return numericValue;
  }

  return fallback;
}

