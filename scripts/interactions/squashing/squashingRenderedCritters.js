// scripts/interactions/squashing/squashingRenderedCritters.js

import {
  reportDiagnostic
} from "../../diagnostics/diagnosticReporter.js";

import {
  applyDeathRecordToCritter,
  isDeathRecordCurrentForCritter
} from "../../critterState/critterLifecycle.js";

import {
  getSceneRect
} from "../../foundry/foundryCompatibility.js";

import {
  createPresetFrameSetCacheKey,
  resolvePresetAnimationFrameSetDefinition
} from "../../rendering/assets/textureAssets.js";

import {
  clearLocalCritterSquashPendingState,
  resolveLocalCritterLifecycle
} from "./squashingPendingState.js";

import {
  clearContactLatchesForCritter
} from "./squashingContactLatches.js";

import {
  resolveCritterPreset
} from "./squashingPopulationLookup.js";

import {
  getLocalCritterLifecycle,
  getLocalCritterRespawnSeed,
  getLocalCritterSquishProgressRecord,
  getRuntime
} from "./squashingRuntimeAccess.js";

import {
  normaliseIdentifier
} from "./squashingValueUtils.js";

/**
 * Apply synchronised durability progress to the current rendered population.
 *
 * Missing current-lifecycle records imply zero progress.
 *
 * @param {string} sceneId - Synchronised Scene identifier.
 * @param {Map<string, object>|null} progressRecords
 *   Optional progress Map supplied by the Scene-state hook.
 */
export function applyDurabilityToCurrentPopulation(
  sceneId,
  progressRecords
) {
  const runtime =
    getRuntime();

  if (
    !runtime ||
    runtime.sceneId !==
      sceneId ||
    !Array.isArray(
      runtime.critters
    )
  ) {
    return;
  }

  for (
    const critter of
    runtime.critters
  ) {
    if (
      !isUsableLocalCritter(
        critter
      )
    ) {
      continue;
    }

    const lifecycle =
      resolveLocalCritterLifecycle(
        sceneId,
        critter
      );

    const suppliedRecord =
      progressRecords instanceof
        Map
        ? progressRecords.get(
            critter.id
          ) ??
          null
        : null;

    const progressRecord =
      suppliedRecord ??
      getLocalCritterSquishProgressRecord(
        sceneId,
        critter.id
      );

    const progressApplies =
      progressRecord &&
      Number(
        progressRecord.lifecycle
      ) ===
        lifecycle;

    critter.squishProgress =
      progressApplies
        ? Number(
            progressRecord.progress
          ) || 0
        : 0;

    if (
      progressApplies &&
      critter.squashPending ===
        true
    ) {
      clearLocalCritterSquashPendingState(
        critter
      );
    }
  }
}

/**
 * Apply all active authoritative deaths to matching rendered critters.
 *
 * @param {string} sceneId - Scene receiving the authoritative state.
 * @param {Map<string, object>} deathRecords - Active death records.
 */
export function applyActiveDeathsToCurrentPopulation(
  sceneId,
  deathRecords
) {
  const runtime = getRuntime();

  if (
    !runtime ||
    runtime.sceneId !== sceneId ||
    !Array.isArray(runtime.critters)
  ) {
    return;
  }

  for (const deathRecord of deathRecords.values()) {
    const critterId = normaliseIdentifier(
      deathRecord?.critterId
    );

    if (!critterId) continue;

    applyAuthoritativeDeathToLocalCritter(
      sceneId,
      critterId,
      deathRecord
    );
  }
}

/**
 * Apply one death record to one matching rendered critter without destroying
 * its sprite.
 *
 * @param {string} sceneId - Scene containing the critter.
 * @param {string} critterId - Stable critter-slot identifier.
 * @param {object} deathRecord - Authoritative death record.
 * @returns {boolean} True when a matching local state was updated.
 */
export function applyAuthoritativeDeathToLocalCritter(
  sceneId,
  critterId,
  deathRecord
) {
  const critter = findLocallyRenderedCritter(
    sceneId,
    critterId
  );

  if (!critter) return false;

  /**
   * A full Scene snapshot may arrive after the renderer created lifecycle-zero
   * sprites. Bring the lightweight local slot forward to the synchronised
   * lifecycle before applying its active death record. The authoritative death
   * position and frame replace any intermediate local render state.
   */
  const synchronisedLifecycle = getLocalCritterLifecycle(
    sceneId,
    critterId
  );

  if (
    Number(critter.lifecycle ?? 0) <
      synchronisedLifecycle &&
    Number(deathRecord?.lifecycle) ===
      synchronisedLifecycle
  ) {
    critter.lifecycle =
      synchronisedLifecycle;

    critter.respawnSeed =
      getLocalCritterRespawnSeed(
        sceneId,
        critterId
      );
  }

  if (
    !isDeathRecordCurrentForCritter(
      critter,
      deathRecord
    )
  ) {
    return false;
  }

  let applied;

  try {
    applied = applyDeathRecordToCritter(
      critter,
      deathRecord,
      Date.now()
    );
  } catch (error) {
    reportDiagnostic({
      code:
        "squashing.rendered-death-apply-failed",
      severity:
        "warn",
      message:
        `Authoritative death could not be applied to "${critterId}".`,
      context: {
        sceneId,
        critterId,
        lifecycle:
          deathRecord?.lifecycle ?? null
      },
      nextAction:
        "Rebuild or reload the Scene if the local rendered critter remains out of sync.",
      error
    });

    return false;
  }

  if (!applied) return false;

  clearLocalCritterSquashPendingState(
    critter
  );

  clearContactLatchesForCritter(
    sceneId,
    critterId
  );

  /**
   * Animation lifecycle checks consume the generic suppression flags.
   * paused also suppresses species behaviour that checks the pause field.
   */
  critter.motionSuppressed = true;
  critter.behaviourSuppressed = true;
  critter.paused = true;
  critter.pauseRemainingMs = Number.MAX_SAFE_INTEGER;

  applyDeathVisualState(
    critter
  );

  return true;
}

/**
 * Apply one critter's current authoritative death state to its PIXI sprite.
 *
 * @param {object} critter - Mutable local critter state.
 */
export function applyDeathVisualState(
  critter
) {
  const deathRecord =
    critter.deathRecord;

  const sprite =
    critter.sprite;

  if (
    !deathRecord ||
    !sprite ||
    sprite.destroyed
  ) {
    return;
  }

  const frameIndex = Number(
    deathRecord.deathFrameIndex
  );

  const frames = Array.isArray(
    critter.frames
  )
    ? critter.frames
    : null;

  const deathTexture =
    frames?.[frameIndex];

  if (deathTexture) {
    sprite.texture = deathTexture;
  }

  if (
    typeof sprite.position?.set ===
      "function"
  ) {
    sprite.position.set(
      deathRecord.deathX,
      deathRecord.deathY
    );
  } else {
    sprite.x = deathRecord.deathX;
    sprite.y = deathRecord.deathY;
  }

  const baseAlpha = resolveBaseCritterAlpha(
    critter
  );

  const fadeAlpha = Math.min(
    1,
    Math.max(
      0,
      Number.isFinite(
        Number(critter.deathFadeAlpha)
      )
        ? Number(critter.deathFadeAlpha)
        : 1
    )
  );

  critter.alpha = baseAlpha;
  sprite.alpha =
    baseAlpha *
    fadeAlpha;

  /**
   * Preserve viewport culling. A corpse outside the extended viewport remains
   * hidden until animation.js marks it visible again.
   */
  sprite.visible =
    critter.viewportVisible !== false;
}

/**
 * Reset all currently rendered stable slots after a destructive lifecycle
 * reset.
 */
export function resetCurrentRenderedCritterLifecycles() {
  const runtime = getRuntime();

  if (
    !runtime ||
    !Array.isArray(runtime.critters)
  ) {
    return;
  }

  const sceneRect = getSceneRect();

  for (const critter of runtime.critters) {
    if (!isUsableLocalCritter(critter)) continue;

    const preset = resolveCritterPreset(
      critter,
      runtime
    );

    const frames = Array.isArray(critter.frames)
      ? critter.frames
      : resolveDefaultPresetFrames(
          runtime,
          preset
        );

    if (
      !sceneRect ||
      !preset ||
      !Array.isArray(frames) ||
      typeof critter.critterType?.resetForRespawn !==
        "function"
    ) {
      reportDiagnostic({
        code:
          "squashing.lifecycle-reset-context-incomplete",
        severity:
          "warn",
        message:
          `Critter "${critter.id}" could not be reset after lifecycle reset because its critter type reset context is incomplete.`,
        context: {
          sceneId:
            runtime.sceneId ?? null,
          critterId:
            critter.id ?? null,
          hasSceneRect:
            Boolean(sceneRect),
          hasPreset:
            Boolean(preset),
          hasFrames:
            Array.isArray(frames),
          hasResetForRespawn:
            typeof critter.critterType?.resetForRespawn ===
              "function"
        },
        nextAction:
          "Check the critter preset, frame cache, and critter type resetForRespawn implementation."
      });

      continue;
    }

    try {
      critter.critterType.resetForRespawn(
        critter,
        {
          runtime,
          sceneId: runtime.sceneId,
          preset,
          frames,
          sceneRect,
          lifecycle: 0,
          respawnSeed: null
        }
      );
    } catch (error) {
      reportDiagnostic({
        code:
          "squashing.lifecycle-reset-failed",
        severity:
          "warn",
        message:
          `Critter "${critter.id}" could not be reset through its critter type.`,
        context: {
          sceneId:
            runtime.sceneId ?? null,
          critterId:
            critter.id ?? null,
          typeId:
            critter.typeId ??
            critter.critterType?.id ??
            null
        },
        nextAction:
          "Check the critter type resetForRespawn implementation and the current renderer state.",
        error
      });
    }
  }
}

function resolveDefaultPresetFrames(
  runtime,
  preset
) {
  if (
    !runtime?.frames ||
    typeof runtime.frames.get !==
      "function" ||
    !preset
  ) {
    return null;
  }

  let defaultFrameSet;

  try {
    defaultFrameSet =
      resolvePresetAnimationFrameSetDefinition(
        preset
      );
  } catch {
    return null;
  }

  return runtime.frames.get(
    createPresetFrameSetCacheKey(
      preset,
      defaultFrameSet.id
    )
  );
}

/**
 * Return one matching locally rendered critter.
 *
 * @param {string} sceneId - Scene containing the stable slot.
 * @param {string} critterId - Stable critter identifier.
 * @returns {object|null} Matching local critter or null.
 */
export function findLocallyRenderedCritter(
  sceneId,
  critterId
) {
  const runtime = getRuntime();

  if (
    !runtime ||
    runtime.sceneId !== sceneId ||
    !Array.isArray(runtime.critters)
  ) {
    return null;
  }

  return (
    runtime.critters.find(
      (critter) =>
        critter?.id === critterId
    ) ??
    null
  );
}
/**
 * Resolve one critter's ordinary full-opacity value.
 *
 * @param {object} critter - Mutable local critter state.
 * @returns {number} Safe alpha between zero and one.
 */
export function resolveBaseCritterAlpha(
  critter
) {
  const candidates = [
    critter.baseAlpha,
    critter.alpha,
    critter.sprite?.alpha,
    1
  ];

  for (const candidate of candidates) {
    const numericValue = Number(candidate);

    if (Number.isFinite(numericValue)) {
      return Math.min(
        1,
        Math.max(
          0,
          numericValue
        )
      );
    }
  }

  return 1;
}

/**
 * Determine whether a critter has the minimum local render state required for
 * collision, death-state application, or reset handling.
 *
 * Off-screen living critters remain structurally usable because animation.js
 * continues tracking their logical world position.
 *
 * @param {object|null} critter - Candidate critter.
 * @returns {boolean} True when local processing is possible.
 */
export function isUsableLocalCritter(critter) {
  return Boolean(
    critter &&
    typeof critter === "object" &&
    normaliseIdentifier(critter.id) &&
    critter.sprite &&
    !critter.sprite.destroyed &&
    Number.isFinite(critter.x) &&
    Number.isFinite(critter.y)
  );
}
