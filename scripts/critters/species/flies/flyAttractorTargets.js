// scripts/critters/species/flies/flyAttractorTargets.js

import {collectTokenCandidates, isTokenCompatibleWithObserverLevel, resolveTokenActor, resolveTokenDocument, isTokenHidden, resolveTokenCentre, resolveTokenRadiusPx, resolveTokenLevelId} from "../../../simulation/perception/tokenPerception.js";
import {getPopulationPreparationCache} from "../../../simulation/movement/populationMovementContext.js";

import {
  ACTOR_FLY_ATTRACTION_CONFIGURATION_SOURCES,
  ACTOR_FLY_ATTRACTION_MODES,
  getActorFlyAttractionConfiguration
} from "../../../config/actorFlyAttractionConfiguration.js";

import {
  isActorAtZeroHitPoints,
  resolveTokenElevationBand
} from "../../../foundry/foundryCompatibility.js";

import {
  firstElevationBand,
  firstIdentifier,
  firstPlainObject,
  normaliseOptionalIdentifier
} from "./flyValueUtils.js";

const FLY_ATTRACTOR_RESOURCE_ID =
  "fly.attractor-targets";

const FLY_ATTRACTOR_SNAPSHOT_MAXIMUM_AGE_MS =
  250;

export const FLY_ATTRACTOR_SOURCES =
  Object.freeze({
    ACTOR_CONFIGURATION:
      "actor-configuration",

    ACTOR_FLAG:
      "actor-flag",

    ZERO_HIT_POINTS:
      "zero-hit-points"
  });

/**
 * Resolve every visible Scene token that can attract flies.
 *
 * Explicit actor flags work in every game system. Automatic zero-HP
 * attraction is delegated to the generic system actor compatibility facade,
 * which currently supports D&D 5e and PF2e only.
 *
 * @param {object} context - Generic critter update context.
 * @param {object} critter - Mutable fly state.
 * @returns {readonly Readonly<object>[]} Immutable attractor targets.
 */
export function resolveFlyAttractorTargets(
  context,
  critter
) {
  return resolveFlyAttractorSnapshot(
    context,
    critter
  ).targets;
}

/**
 * Resolve one immutable attractor snapshot for the current population step and
 * fly level. Production contexts provide a per-population fixed-step cache;
 * direct or transitional callers safely fall back to an uncached snapshot.
 *
 * @param {object} context - Generic critter update context.
 * @param {object} critter - Mutable fly state.
 * @returns {Readonly<{targets:readonly object[],targetsById:Map}>} Snapshot.
 */
export function resolveFlyAttractorSnapshot(
  context,
  critter
) {
  const flyLevelContext =
    resolveFlyLevelContext(
      critter,
      context
    );

  const frameCache = getPopulationPreparationCache(context, true);

  const cacheKey =
    createFlyAttractorSnapshotCacheKey(
      flyLevelContext
    );

  const frameCached =
    frameCache?.get(
      cacheKey
    );

  if (frameCached) {
    return frameCached;
  }

  const resourceCache =
    context?.services?.resources ??
    context?.population?.services?.resources ??
    null;

  const build =
    () =>
      createFlyAttractorSnapshot(
        context,
        flyLevelContext
      );

  const snapshot =
    typeof resourceCache?.getOrBuild ===
      "function"
      ? resourceCache.getOrBuild({
          resourceId:
            FLY_ATTRACTOR_RESOURCE_ID,
          variantKey:
            cacheKey,
          revision:
            resolveFlyAttractorSnapshotRevision(
              context
            ),
          maximumAgeMs:
            FLY_ATTRACTOR_SNAPSHOT_MAXIMUM_AGE_MS,
          currentTime:
            resolveFlyAttractorSnapshotTime(
              context
            ),
          build
        })
      : build();

  frameCache?.set(
    cacheKey,
    snapshot
  );

  return snapshot;
}

function createFlyAttractorSnapshot(
  context,
  flyLevelContext
) {
  const candidates = collectTokenCandidates(context);

  const targets =
    [];

  const targetsById =
    new Map();

  for (
    let index = 0;
    index < candidates.length;
    index += 1
  ) {
    const target =
      normaliseFlyAttractorTarget(
        candidates[index],
        index,
        flyLevelContext
      );

    if (
      !target ||
      targetsById.has(
        target.id
      )
    ) {
      continue;
    }

    targetsById.set(
      target.id,
      target
    );

    targets.push(
      target
    );
  }

  return Object.freeze({
    targets:
      Object.freeze(
        targets
      ),

    targetsById
  });
}

function createFlyAttractorSnapshotCacheKey(
  flyLevelContext
) {
  const levelId =
    normaliseOptionalIdentifier(
      flyLevelContext?.levelId
    ) ??
    "";

  const bottom =
    Number(
      flyLevelContext?.elevationBand?.bottom
    );

  const top =
    Number(
      flyLevelContext?.elevationBand?.top
    );

  return [
    "fly-attractor-snapshot",
    levelId,
    Number.isFinite(
      bottom
    )
      ? bottom
      : "",
    Number.isFinite(
      top
    )
      ? top
      : ""
  ].join(
    "|"
  );
}

/**
 * Determine whether one actor is a fly attractor.
 *
 * @param {unknown} actor - ActorDocument or Actor-like object.
 * @returns {Readonly<{attracts:boolean,source:string|null}>} Result.
 */
export function resolveActorFlyAttraction(
  actor
) {
  if (
    !actor ||
    typeof actor !==
      "object"
  ) {
    return Object.freeze({
      attracts:
        false,
      source:
        null,
      mode:
        ACTOR_FLY_ATTRACTION_MODES.AUTOMATIC
    });
  }

  const configuration =
    getActorFlyAttractionConfiguration(
      actor
    );

  if (
    configuration.mode ===
      ACTOR_FLY_ATTRACTION_MODES.NEVER
  ) {
    return Object.freeze({
      attracts:
        false,
      source:
        null,
      mode:
        configuration.mode
    });
  }

  if (
    configuration.mode ===
      ACTOR_FLY_ATTRACTION_MODES.ALWAYS
  ) {
    return Object.freeze({
      attracts:
        true,
      source:
        configuration.source ===
          ACTOR_FLY_ATTRACTION_CONFIGURATION_SOURCES.LEGACY_FLAG
          ? FLY_ATTRACTOR_SOURCES.ACTOR_FLAG
          : FLY_ATTRACTOR_SOURCES.ACTOR_CONFIGURATION,
      mode:
        configuration.mode
    });
  }

  if (
    isActorAtZeroHitPoints(
      actor
    )
  ) {
    return Object.freeze({
      attracts:
        true,
      source:
        FLY_ATTRACTOR_SOURCES.ZERO_HIT_POINTS,
      mode:
        configuration.mode
    });
  }

  return Object.freeze({
    attracts:
      false,
    source:
      null,
    mode:
      configuration.mode
  });
}

function normaliseFlyAttractorTarget(
  token,
  index,
  flyLevelContext
) {
  if (
    !token ||
    typeof token !==
      "object" ||
    isTokenHidden(
      token
    )
  ) {
    return null;
  }

  const actor =
    resolveTokenActor(
      token
    );

  const attraction =
    resolveActorFlyAttraction(
      actor
    );

  if (
    attraction.attracts !==
      true
  ) {
    return null;
  }

  if (
    !isTokenCompatibleWithObserverLevel(
      token,
      flyLevelContext
    )
  ) {
    return null;
  }

  const point =
    resolveTokenCentre(
      token
    );

  if (!point) {
    return null;
  }

  const document =
    resolveTokenDocument(
      token
    );

  const id =
    normaliseOptionalIdentifier(
      token.id ??
      document?.id ??
      token.object?.id ??
      token.object?.document?.id
    ) ??
    `token-${index}-${point.x}-${point.y}`;

  return Object.freeze({
    id,

    tokenId:
      id,

    actorId:
      normaliseOptionalIdentifier(
        actor?.id
      ),

    x:
      point.x,

    y:
      point.y,

    radiusPx:
      resolveTokenRadiusPx(
        token
      ),

    source:
      attraction.source,

    levelId:
      resolveTokenLevelId(
        token
      ),

    elevationBand:
      resolveTokenElevationBand(
        document ??
        token
      )
  });
}

function resolveFlyLevelContext(
  critter,
  context
) {
  const populationLevel =
    firstPlainObject(
      critter?.populationLevel,
      critter?.level,
      context?.populationLevel,
      context?.level,
      context?.frame?.populationLevel,
      context?.population?.populationLevel,
      context?.population?.level,
      context?.environment?.populationLevel,
      context?.sharedPopulationState?.metadata?.populationLevel,
      context?.sharedPopulationState?.metadata
    );

  return Object.freeze({
    levelId:
      firstIdentifier(
        critter?.levelId,
        populationLevel?.levelId,
        context?.levelId,
        context?.frame?.populationLevel?.levelId,
        context?.population?.levelId,
        context?.population?.populationLevel?.levelId,
        context?.sharedPopulationState?.metadata?.levelId
      ),

    elevationBand:
      firstElevationBand(
        critter?.elevationBand,
        populationLevel?.elevationBand,
        context?.elevationBand,
        context?.frame?.populationLevel?.elevationBand,
        context?.population?.elevationBand,
        context?.population?.populationLevel?.elevationBand,
        context?.environment?.elevationBand,
        context?.sharedPopulationState?.metadata?.elevationBand
      )
  });
}

function resolveFlyAttractorSnapshotRevision(
  context
) {
  for (
    const value of
    [
      context?.tokenRevision,
      context?.frame?.tokenRevision,
      context?.environment?.tokenRevision,
      context?.runtime?.tokens?.revision,
      context?.runtime?.tokenRevision,
      globalThis.canvas?.tokens?.revision,
      globalThis.canvas?.scene?.tokens?.revision
    ]
  ) {
    if (
      value !==
        null &&
      value !==
        undefined
    ) {
      return String(
        value
      );
    }
  }

  return "time-bounded";
}

function resolveFlyAttractorSnapshotTime(
  context
) {
  for (
    const value of
    [
      context?.currentTime,
      context?.frame?.currentTime
    ]
  ) {
    const numericValue =
      Number(
        value
      );

    if (
      Number.isFinite(
        numericValue
      )
    ) {
      return numericValue;
    }
  }

  return Date.now();
}
