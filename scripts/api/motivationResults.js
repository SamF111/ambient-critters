// scripts/api/motivationResults.js

import {
  createCritterMotivationSnapshot
} from "../critterState/critterMotivation.js";

import {
  createCritterMotivationDecisionSnapshot
} from "../critterState/critterMotivationDecisions.js";

import {
  deepFreezeClone,
  normaliseOptionalIdentifier
} from "./publicData.js";

import {
  refreshPublicDebugOverlay
} from "./debugOverlayAccess.js";

import {
  createPublicRuntimeCritterSnapshot,
  resolveCritterPopulationId,
  resolveCritterPresetId,
  resolveCritterTypeId
} from "./runtimeCritterSnapshots.js";

/**
 * Create a public read-only motivation result.
 *
 * @param {object} options - Result values.
 * @returns {Readonly<object>} Result snapshot.
 */
export function createPublicMotivationSnapshotResult(
  options
) {
  const critter =
    options.critter;

  return deepFreezeClone({
    ok:
      true,

    action:
      options.action,

    critterId:
      normaliseOptionalIdentifier(
        critter?.id
      ),

    populationId:
      resolveCritterPopulationId(
        critter
      ),

    typeId:
      resolveCritterTypeId(
        critter
      ),

    presetId:
      resolveCritterPresetId(
        critter
      ),

    motivation:
      createCritterMotivationSnapshot(
        options.motivation == null
          ? critter
          : {
              motivation: options.motivation,
              motivationConfiguration: critter?.motivationConfiguration
            }
      ),

    decisions:
      createCritterMotivationDecisionSnapshot(
        critter
      )
  });
}

/**
 * Create a public read-only perception result.
 *
 * @param {object} options - Result values.
 * @returns {Readonly<object>} Result snapshot.
 */
export function createPublicPerceptionSnapshotResult(
  options
) {
  const critter =
    options.critter;

  return deepFreezeClone({
    ok:
      true,

    action:
      options.action,

    critterId:
      normaliseOptionalIdentifier(
        critter?.id
      ),

    populationId:
      resolveCritterPopulationId(
        critter
      ),

    typeId:
      resolveCritterTypeId(
        critter
      ),

    presetId:
      resolveCritterPresetId(
        critter
      ),

    perception:
      options.perception
  });
}

/**
 * Create a public mutation result and refresh local debug diagnostics.
 *
 * @param {object} options - Result values.
 * @returns {Readonly<object>} Mutation result.
 */
export function createPublicMotivationMutationResult(
  options
) {
  refreshPublicDebugOverlay(
    options.runtime
  );

  return deepFreezeClone({
    ...createPublicMotivationSnapshotResult(
      options
    ),

    critter:
      createPublicRuntimeCritterSnapshot(
        options.critter
      )
  });
}
