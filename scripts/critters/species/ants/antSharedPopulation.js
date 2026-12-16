// scripts/critters/species/ants/antSharedPopulation.js
// Purpose: Generate shared trails and retain or rebind existing trail assignments.

import {
  clearTrailAssignment
} from "./antStateMachine.js";

import {
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

import {
  createCritterSeed,
  createSeededRandom
} from "../../../util/seededRandom.js";

import {
  resolvePopulationEnvironmentReference,
  resolvePopulationServicesReference
} from "../../../runtime/runtimeReferences.js";

import {
  createTrailsForPresetSteps
} from "../../../simulation/trails/proceduralTrailGeneration.js";

import {
  resolvePopulationId,
  normaliseOptionalNonNegativeInteger,
  normaliseOptionalIdentifier,
  normaliseSceneRectangle
} from "./antTypeValues.js";

/** Delegate createSharedPopulationStateSteps through the owning CritterType instance. */
export function* createAntSharedPopulationStateSteps(
  type,
  context = {}
) {
  if (
    !context ||
    typeof context !==
      "object"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | Ant shared population state requires a context object.`
    );
  }

  const preset =
    context.preset ??
    type.configuration;

  type.validatePreset(
    preset
  );

  const sceneRect =
    normaliseSceneRectangle(
      context.sceneRect ??
      context.bounds
    );

  const renderedPopulation =
    normaliseOptionalNonNegativeInteger(
      context.renderedPopulation ??
      context.population ??
      context.requestedPopulation,
      "sharedPopulation.renderedPopulation"
    );

  const randomSource =
    resolveSharedPopulationRandomSource({
      context,
      preset
    });

  const generationOptions =
    createSharedPopulationTrailGenerationOptions(
      context
    );

  const trails =
    yield* createTrailsForPresetSteps(
      preset,
      sceneRect,
      randomSource,
      renderedPopulation,
      generationOptions
    );

  const state = type.normaliseSharedPopulationState({
    trails,

    movement: {
      model:
        preset.movementModel ??
        "procedural-trails"
    },

    metadata: {
      typeId:
        type.typeId,

      populationId:
        resolvePopulationId({
          populationId:
            context.populationId ??
            preset.populationId ??
            preset.id,

          preset
        }),

      presetId:
        preset.id,

      wallGeometryRevision:
        generationOptions.wallGeometryRevision ??
        null,

      populationLevel:
        context.populationLevel ??
        context.level ??
        null,

      levelProvider:
        context.populationLevel?.provider ??
        context.populationLevel?.levelProvider ??
        context.levelProvider ??
        null,

      levelId:
        context.populationLevel?.levelId ??
        context.levelId ??
        null,

      levelLabel:
        context.populationLevel?.levelLabel ??
        context.levelLabel ??
        null,

      elevationBand:
        context.populationLevel?.elevationBand ??
        context.elevationBand ??
        null
    }
  });
  const existing = new Set(context.existingTrails ?? []);
  return Object.freeze({...state, trails: Object.freeze(state.trails.map((trail, index) =>
    existing.has(trails[index]) ? trails[index] : trail))});
}


/** Delegate onSharedPopulationStateChanged through the owning CritterType instance. */
export function rebindAntSharedPopulationTrails({population, previous, sharedState}) {
  const oldTrails = new Map(previous.trails.map(trail => [trail.id, trail]));
  const retainedIds = new Set(sharedState.trails.filter(trail => oldTrails.get(trail.id) === trail).map(trail => trail.id));
  for (const critter of population.critters) {
    if (!critter.trailId || retainedIds.has(critter.trailId)) continue;
    const old=oldTrails.get(critter.trailId);
    const rootId=old?.wallRepair?.source?.id ?? old?.id;
    const oldOffset=old?.wallRepair?.startDistancePx ?? 0;
    const seeking=critter.movementState==='seeking-trail';
    const distance=Number(seeking ? critter.trailJoinDistancePx : critter.trailDistancePx)+oldOffset;
    const replacement=sharedState.trails.find(trail=>
      (trail.wallRepair?.source?.id ?? trail.id)===rootId &&
      distance>=(trail.wallRepair?.startDistancePx ?? 0) &&
      distance<=(trail.wallRepair?.endDistancePx ?? trail.totalLengthPx));
    if (!replacement) {clearTrailAssignment(critter);continue;}
    const offset=replacement.wallRepair?.startDistancePx ?? 0;
    critter.trailId=replacement.id;
    critter.trailDistancePx=Math.max(0,Math.min(replacement.totalLengthPx,
      (Number(critter.trailDistancePx)||0)+oldOffset-offset));
    critter.trailJoinDistancePx=Math.max(0,Math.min(replacement.totalLengthPx,
      (Number(critter.trailJoinDistancePx)||0)+oldOffset-offset));
  }
}


/**
 * Create the wall options passed to generic trail generation.
 *
 * @param {object} context - Shared population creation context.
 * @returns {object} Plain trail generation options.
 */
function createSharedPopulationTrailGenerationOptions(
  context
) {
  const environment =
    resolvePopulationEnvironmentReference(
      context
    );

  const services =
    resolvePopulationServicesReference(
      context
    );

  const regionRestrictions =
    services?.regionRestrictions ??
    null;

  const regionRestrictionIndex =
    context.regionRestrictionIndex ??
    environment?.getRegionRestrictionIndex?.() ??
    environment?.regionRestrictionIndex ??
    regionRestrictions?.getRegionRestrictionIndex?.() ??
    regionRestrictions?.index ??
    null;

  const regionRestrictionDiagnostics =
    context.regionRestrictionDiagnostics ??
    environment?.getRegionRestrictionDiagnostics?.() ??
    environment?.regionRestrictionDiagnostics ??
    regionRestrictions?.getDiagnostics?.() ??
    regionRestrictions?.diagnostics ??
    null;

  const regionRestrictionActive =
    context.regionRestrictionActive ??
    environment?.isRegionRestrictionActive?.() ??
    regionRestrictions?.isActive?.() ??
    regionRestrictionDiagnostics?.active ??
    regionRestrictionIndex?.active ??
    false;

  const isTrailPointAllowed =
    typeof context.isTrailPointAllowed ===
      "function"
      ? context.isTrailPointAllowed
      : typeof context.isMovementPointAllowed ===
        "function"
        ? context.isMovementPointAllowed
        : typeof environment?.isMovementPointAllowed ===
          "function"
          ? environment.isMovementPointAllowed.bind(
              environment
            )
          : typeof environment?.isPointAllowedByRegionRestriction ===
            "function"
            ? environment.isPointAllowedByRegionRestriction.bind(
                environment
              )
            : typeof regionRestrictions?.isMovementPointAllowed ===
              "function"
              ? regionRestrictions.isMovementPointAllowed.bind(
                  regionRestrictions
                )
              : typeof regionRestrictions?.isPointAllowed ===
                "function"
                ? regionRestrictions.isPointAllowed.bind(
                    regionRestrictions
                  )
                : null;

  const sampleAllowedRegionPoint =
    typeof context.sampleAllowedRegionPoint ===
      "function"
      ? context.sampleAllowedRegionPoint
      : typeof environment?.sampleAllowedRegionPoint ===
        "function"
        ? environment.sampleAllowedRegionPoint.bind(
            environment
          )
        : typeof regionRestrictions?.sampleAllowedRegionPoint ===
          "function"
          ? regionRestrictions.sampleAllowedRegionPoint.bind(
              regionRestrictions
            )
          : null;

  return {
    existingTrails: context.existingTrails,
    repairExistingTrails: context.repairExistingTrails,
    wallChanges: context.wallChanges,
    wallSegments:
      context.wallSegments ??
      (
        typeof environment?.getMovementWalls ===
          "function"
          ? environment.getMovementWalls()
          : null
      ) ??
      [],

    wallPolicy:
      context.wallPolicy ??
      environment?.wallPolicy ??
      null,

    wallGeometryRevision:
      context.wallGeometryRevision ??
      environment?.wallGeometryRevision ??
      null,

    environment,

    services,

    regionRestrictionIndex,

    regionRestrictionDiagnostics,

    regionRestrictionActive,

    isTrailPointAllowed,

    sampleAllowedRegionPoint
  };
}

/**
 * Resolve the random source for ant shared population state.
 *
 * Callers may supply an existing randomSource for tests. Normal renderer use
 * receives a deterministic Scene/preset seed so generated shared trails remain
 * stable for the same Scene and preset.
 *
 * @param {object} options - Random-source values.
 * @returns {Function|object} Random source accepted by createTrailsForPreset().
 */
function resolveSharedPopulationRandomSource({
  context,
  preset
}) {
  const suppliedRandomSource =
    context.randomSource ??
    context.random;

  if (
    typeof suppliedRandomSource ===
      "function" ||
    (
      suppliedRandomSource &&
      typeof suppliedRandomSource ===
        "object"
    )
  ) {
    return suppliedRandomSource;
  }

  const sceneId =
    normaliseOptionalIdentifier(
      context.sceneId ??
      context.runtime?.sceneId
    ) ??
    "unresolved-scene";

  const seed =
    createCritterSeed(
      sceneId,
      `${preset.id}:shared-population`,
      0
    );

  return createSeededRandom(
    seed
  );
}

/**
 * Resolve trails from a generic shared population state.
 *
 * @param {object|null} sharedPopulationState - Generic shared state.
 * @returns {object[]} Shared procedural trails.
 */
export function resolveSharedPopulationTrails(
  sharedPopulationState
) {
  if (
    Array.isArray(
      sharedPopulationState?.trails
    )
  ) {
    return sharedPopulationState.trails;
  }

  return [];
}
