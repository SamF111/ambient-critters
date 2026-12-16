// scripts/api/runtimeCritterSnapshots.js
// Purpose: expose detached critter identity, simulation, and sprite visibility facts.

import {
  createCritterMotivationSnapshot
} from "../critterState/critterMotivation.js";

import {
  createCritterMotivationDecisionSnapshot
} from "../critterState/critterMotivationDecisions.js";

import {
  normaliseElevationBandSnapshot,
  normaliseNonNegativeInteger,
  normaliseOptionalFiniteNumber,
  normaliseOptionalIdentifier,
  normaliseOptionalPositiveNumber
} from "./publicData.js";

/**
 * Create plain runtime critter identity and diagnostic snapshots.
 *
 * The public API deliberately strips PIXI sprites, textures, frame arrays,
 * random functions, CritterType instances, Maps, and mutable runtime objects.
 * The returned data is only for console diagnostics and generic identity
 * checks.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {object[]} Plain critter snapshots.
 */
export function createPublicRuntimeCritterSnapshots(
  runtime
) {
  const critters =
    Array.isArray(
      runtime?.critters
    )
      ? runtime.critters
      : [];

  return critters
    .filter(
      (
        critter
      ) =>
        critter &&
        typeof critter ===
          "object" &&
        !Array.isArray(
          critter
        )
    )
    .map(
      createPublicRuntimeCritterSnapshot
    );
}

/**
 * Create one plain runtime critter diagnostic snapshot.
 *
 * This snapshot exposes the generic identity contract while excluding
 * mutable render objects and implementation-only references.
 *
 * @param {object} critter - Runtime critter state.
 * @returns {object} Plain critter snapshot.
 */
export function createPublicRuntimeCritterSnapshot(
  critter
) {
  return {
    id:
      normaliseOptionalIdentifier(
        critter.id
      ),

    index:
      normaliseNonNegativeInteger(
        critter.index
      ),

    typeId:
      resolveCritterTypeId(
        critter
      ),

    populationId:
      resolveCritterPopulationId(
        critter
      ),

    presetId:
      resolveCritterPresetId(
        critter
      ),

    variantId:
      normaliseOptionalIdentifier(
        critter.variant ??
        critter.variantId ??
        critter.preset?.variant
      ),

    lifecycle:
      normaliseNonNegativeInteger(
        critter.lifecycle
      ),

    lifecycleState:
      normaliseOptionalIdentifier(
        critter.lifecycleState
      ),

    // Includes normal cadence accumulation as well as overdue work.
    // Read on demand; this is not a per-frame timer or a wall-clock delay.
    accumulatedSimulationMs:
      normaliseOptionalPositiveNumber(critter.offscreenElapsedMs) ?? 0,

    movementState:
      normaliseOptionalIdentifier(
        critter.movementState
      ),

    motivation:
      createCritterMotivationSnapshot(
        critter
      ),

    motivationDecisions:
      createCritterMotivationDecisionSnapshot(
        critter
      ),

    activeFrameSetId:
      normaliseOptionalIdentifier(
        critter.activeFrameSetId
      ),

    previousFrameSetId:
      normaliseOptionalIdentifier(
        critter.previousFrameSetId
      ),

    deathFrameSetId:
      normaliseOptionalIdentifier(
        critter.deathFrameSetId
      ),

    displayedFrameIndex:
      normaliseNonNegativeInteger(
        critter.displayedFrameIndex
      ),

    animationFrame:
      normaliseNonNegativeInteger(
        critter.animationFrame
      ),

    animationFinished:
      critter.animationFinished ===
        true,

    animationLoopCount:
      normaliseNonNegativeInteger(
        critter.animationLoopCount
      ),

    x:
      normaliseOptionalFiniteNumber(
        critter.x
      ),

    y:
      normaliseOptionalFiniteNumber(
        critter.y
      ),

    rotation:
      normaliseOptionalFiniteNumber(
        critter.rotation
      ),

    scale:
      normaliseOptionalPositiveNumber(
        critter.scale
      ),

    speciesScale:
      normaliseOptionalPositiveNumber(
        critter.speciesScale
      ),

    sceneScale:
      normaliseOptionalPositiveNumber(
        critter.sceneScale
      ),

    movementSpeedMultiplier:
      normaliseOptionalPositiveNumber(
        critter.movementSpeedMultiplier
      ),

    renderLayerMode:
      normaliseOptionalIdentifier(
        critter.renderLayerMode
      ),

    renderDepthBand:
      normaliseOptionalIdentifier(
        critter.renderDepthBand
      ),

    zIndex:
      normaliseOptionalFiniteNumber(
        critter.zIndex
      ),

    levelProvider:
      normaliseOptionalIdentifier(
        critter.levelProvider ??
        critter.populationLevel?.provider ??
        critter.populationLevel?.levelProvider
      ),

    levelId:
      normaliseOptionalIdentifier(
        critter.levelId ??
        critter.populationLevel?.levelId
      ),

    levelLabel:
      normaliseOptionalIdentifier(
        critter.levelLabel ??
        critter.populationLevel?.levelLabel
      ),

    elevationBand:
      normaliseElevationBandSnapshot(
        critter.elevationBand ??
        critter.populationLevel?.elevationBand
      ),

    visibleByLevel:
      critter.visibleByLevel !==
        false,

    visibleByRegion:
      critter.visibleByRegion !==
        false,

    occludedByRegion:
      critter.occludedByRegion ===
        true,

    regionOcclusionMasked:
      critter.regionOcclusionMasked ===
        true,

    spriteRenderable: critter.sprite?.renderable !== false,
    spriteAlpha: normaliseOptionalFiniteNumber(critter.sprite?.alpha),
    spriteWorldAlpha: normaliseOptionalFiniteNumber(critter.sprite?.worldAlpha),
    spriteWidth: normaliseOptionalFiniteNumber(critter.sprite?.width),
    spriteHeight: normaliseOptionalFiniteNumber(critter.sprite?.height),
    textureValid: critter.sprite?.texture?.valid ?? null,
    textureFrame: critter.sprite?.texture?.frame ? {
      x: critter.sprite.texture.frame.x, y: critter.sprite.texture.frame.y,
      width: critter.sprite.texture.frame.width, height: critter.sprite.texture.frame.height
    } : null,

    spriteVisible:
      critter.sprite?.visible !==
        false,

    squishLevelCompatible:
      critter.squishLevelCompatible !==
        false,

    squishProgress:
      normaliseNonNegativeInteger(
        critter.squishProgress
      ),

    squashable:
      critter.squashable !==
        false,

    squashPending:
      critter.squashPending ===
        true,

    viewportVisible:
      critter.viewportVisible !==
        false,

    hasActiveDeathRecord:
      Boolean(
        critter.deathRecord
      )
  };
}

/**
 * Resolve the public type ID for one runtime critter.
 *
 * @param {object} critter - Runtime critter state.
 * @returns {string|null} Type ID or null.
 */
export function resolveCritterTypeId(
  critter
) {
  return normaliseOptionalIdentifier(
    critter?.typeId ??
    critter?.preset?.typeId
  );
}

/**
 * Resolve the public preset ID for one runtime critter.
 *
 * @param {object} critter - Runtime critter state.
 * @returns {string|null} Preset ID or null.
 */
export function resolveCritterPresetId(
  critter
) {
  return normaliseOptionalIdentifier(
    critter?.presetId ??
    critter?.preset?.id
  );
}

/**
 * Resolve the public population ID for one runtime critter.
 *
 * Population ID falls back to preset ID for older in-memory states so public
 * diagnostics remain stable while registry ownership changes.
 *
 * @param {object} critter - Runtime critter state.
 * @returns {string|null} Population ID or null.
 */
export function resolveCritterPopulationId(
  critter
) {
  return normaliseOptionalIdentifier(
    critter?.populationId ??
    critter?.preset?.populationId ??
    critter?.presetId ??
    critter?.preset?.id
  );
}
