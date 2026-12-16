import {
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

import {
  MobileSpriteCritterType
} from "../../base/MobileSpriteCritterType.js";

import {
  SPIDER_CONFIG
} from "./spiderDefinition.js";

import {
  initialiseSpiderBehaviourState,
  initialiseSpiderWebWaitingState,
  updateSpiderBehaviourState
} from "./spiderBehaviour.js";

import {
  clearSpiderWebTargetRuntimeState,
  createSpiderWebBiasedInitialPlacements
} from "../../../integrations/dynamicWebs/SpiderWebPreferenceService.js";

import {finishIterator} from "../../../util/finishIterator.js";
import {filterSegmentsForPopulationLevel} from "../../../spatial/levelAwareness.js";
import {createWebLayoutSteps} from "../../../webs/webGeometry.js";
import {createWebRegionFootprintValidatorSteps} from "../../../webs/webRegionFootprint.js";
import {normaliseWebConfiguration, MAXIMUM_WEBS_PER_POPULATION, MAXIMUM_RUNTIME_WEBS} from "../../../webs/webConfiguration.js";
import {resolveRegionRestrictionAtPoint} from "../../../spatial/regionRestrictionIndex.js";
import {createPopulationRegionRoleSignature} from "../../../runtime/population/PopulationEnvironment.js";

// Roll back only fields changed by provisional local-web placement, never whole critter objects.
const pendingLocalWebSpawns = new WeakMap();
let localWebPreparationVersion = Symbol();
const webSpawnStateFields = Object.freeze([
  "x", "y", "rotation", "spawnRegionSpawn", "spawnRegionId", "spawnRegionFree", "regionRestrictionFree",
  "spiderMovementState", "spiderMovementStateRemainingMs", "spiderWaitKind", "spiderPreyTargetId",
  "currentSpeed", "steeringRate", "steeringRemainingMs", "animationPaused", "spiderWaitingWebId",
  "spiderWaitingWebPointX", "spiderWaitingWebPointY", "spiderWebPreferenceCooldownUntil", "lastSpiderWebPreference",
  "spiderWebPreferenceNextQueryAt", "spiderWebTargetWebId", "spiderWebTargetPerchId", "spiderWebTargetPointX",
  "spiderWebTargetPointY", "spiderWebTargetApproachX", "spiderWebTargetApproachY", "spiderWebTargetWallX",
  "spiderWebTargetWallY", "spiderWebTargetWebDistanceToWallPx", "spiderWebTargetExpiresAt"
]);

export const SPIDER_CRITTER_TYPE_ID =
  "spider";

export const SPIDER_BEHAVIOR_PROFILE_ID =
  "wall-stalking-spider";

/**
 * Wall-stalking spider implementation of the generic CritterType contract.
 */
export class SpiderCritterType
  extends MobileSpriteCritterType {
  constructor(
    configuration = SPIDER_CONFIG
  ) {
    if (
      !configuration ||
      typeof configuration !==
        "object" ||
      Array.isArray(
        configuration
      )
    ) {
      throw new TypeError(
        `${MODULE_TITLE} | SpiderCritterType requires a spider configuration object.`
      );
    }

    super(
      {
        ...configuration,

        typeId:
          SPIDER_CRITTER_TYPE_ID
      },
      {
        typeId:
          SPIDER_CRITTER_TYPE_ID,

        contextLabel:
          "SpiderCritterType"
      }
    );

    this.validateConfiguration();

    Object.freeze(
      this
    );
  }

  getSharedMovementModel() {
    return SPIDER_BEHAVIOR_PROFILE_ID;
  }

  get localWebPreparationVersion() {return localWebPreparationVersion;}

  createSharedPopulationState(context = {}) {
    return finishIterator(this.createSharedPopulationStateSteps(context));
  }

  /** Stage plain geometry through the normal creation/repair transaction; no live display state. */
  *createSharedPopulationStateSteps(context = {}) {
    const population = context.population;
    const settings = normaliseWebConfiguration(population?.configuration ?? population?.populationEntry ?? population ?? {}, "spider");
    const state = super.createSharedPopulationState(context);
    if (!settings.websEnabled) return state;
    const environment = context.environment;
    const grid = globalThis.canvas?.scene?.grid;
    const candidateGridSize = grid?.type === 0 ? 100 : context.gridSizePx ??
      context.runtime?.activeSceneConfiguration?.gridSizePx ?? context.runtime?.gridSizePx ??
      globalThis.canvas?.grid?.size ?? globalThis.canvas?.dimensions?.size ?? grid?.size ?? 100;
    const gridSizePx = Number.isFinite(candidateGridSize) && candidateGridSize > 0 ? candidateGridSize : 100;
    const walls = filterSegmentsForPopulationLevel({
      segments: context.runtime?.wallGeometry?.navigationSegments ?? context.wallSegments ?? [],
      populationLevel: context.populationLevel
    }).eligibleSegments;
    const allowed = environment?.isSpawnPointAllowed ?? environment?.isMovementPointAllowed;
    const isAllowed = typeof allowed === "function" ? point => allowed.call(environment, point) : () => true;
    const regionRestrictionIndex = context.regionRestrictionIndex ?? environment?.getRegionRestrictionIndex?.() ?? environment?.regionRestrictionIndex;
    const validateFootprintSteps = yield* createWebRegionFootprintValidatorSteps({
      index: regionRestrictionIndex,
      isAllowed,
      roleSignature: (typeof context.resolveRegionRoleSignature === "function"
        ? context.resolveRegionRoleSignature(environment, regionRestrictionIndex, allowed) : null) ??
        createPopulationRegionRoleSignature(environment, regionRestrictionIndex)
    });
    const ownerId = context.populationId ?? population?.id ?? population?.populationId;
    let reserved = 0;
    for (const [id, other] of context.runtime?.populations?.entries?.() ?? []) {
      if (id === ownerId || other.configuration?.websEnabled !== true || other.preset?.typeId !== "spider") continue;
      reserved += Math.min(MAXIMUM_WEBS_PER_POPULATION, other.sharedState?.metadata?.localWebs?.length ?? 0);
    }
    const localWebs = yield* createWebLayoutSteps({
      walls, bounds: context.sceneRect, sizePx: settings.webSize * gridSizePx,
      density: settings.webDensity, maximumWebs: Math.min(MAXIMUM_WEBS_PER_POPULATION, Math.max(0, MAXIMUM_RUNTIME_WEBS - reserved)),
      seed: `${context.runtime?.sceneId ?? context.sceneId ?? ''}:${context.populationId ?? population?.id ?? ''}`,
      isAllowed,
      validateFootprintSteps
    });
    return Object.freeze({...state, metadata: Object.freeze({...state.metadata, localWebs,
      webFootprintOpaqueRegionIds: validateFootprintSteps?.opaqueRegionIds ?? Object.freeze([])})});
  }

  initialiseBehaviourState(
    critter,
    preset
  ) {
    return initialiseSpiderBehaviourState(
      critter,
      preset
    );
  }

  updateBehaviourState(
    critter,
    context
  ) {
    return updateSpiderBehaviourState(
      critter,
      context
    );
  }

  prepareInitialPopulationState(
    context = {}
  ) {
    const preset =
      context.preset ??
      this.configuration;

    const localPlans = context.sharedPopulationState?.metadata?.localWebs;
    const committed = context.localWebsCommitted === true;
    if (Array.isArray(localPlans) && (context.populationEntry?.websEnabled === true || committed)) {
      if (!committed) localWebPreparationVersion = Symbol();
      const critters = Array.isArray(context.critters) ? context.critters : [];
      const plans = context.populationEntry?.websEnabled === true ? localPlans : [];
      let placedCount = 0;
      for (const [index, critter] of critters.entries()) {
        const lifecycle = critter.lifecycle ?? 0;
        let staged = pendingLocalWebSpawns.get(critter);
        if (staged && staged.lifecycle !== lifecycle) {pendingLocalWebSpawns.delete(critter); staged = null;}
        if (committed && !staged && (critter.localWebHomeLifecycle === lifecycle || context.populationEntry?.websEnabled !== true)) continue;
        if (!committed && !staged) {
          staged = {lifecycle, values: Object.fromEntries(webSpawnStateFields.filter(field => Object.hasOwn(critter, field)).map(field => [field, critter[field]]))};
          pendingLocalWebSpawns.set(critter, staged);
        }
        if (committed) {
          pendingLocalWebSpawns.delete(critter);
          const home = critter.localWebHome;
          if (home && critter.localWebHomeLifecycle === lifecycle && plans.some(plan =>
            home.webId === `ambient-web:${encodeURIComponent(context.populationEntry.id ?? context.populationEntry.populationId)}:${plan.id}` &&
            home.x === plan.centre.x && home.y === plan.centre.y && home.wallX === plan.polygon[0].x && home.wallY === plan.polygon[0].y)) {
            placedCount++; continue;
          }
        }
        critter.localWebHomeLifecycle = lifecycle;
        const slot = Number.isInteger(context.localWebHomeIndex) && context.localWebHomeIndex >= 0 ? context.localWebHomeIndex : index;
        const plan = plans[slot % plans.length];
        if (!plan) {
          if (staged) for (const field of webSpawnStateFields) {
            if (Object.hasOwn(staged.values, field)) critter[field] = staged.values[field];
            else delete critter[field];
          }
          critter.localWebHome = null; applySpiderDisplayPosition(critter); continue;
        }
        const ownerId = context.populationEntry.id ?? context.populationEntry.populationId;
        const webId = `ambient-web:${encodeURIComponent(ownerId)}:${plan.id}`;
        critter.localWebHome = Object.freeze({webId, perchId: `${webId}:centre`,
          x: plan.centre.x, y: plan.centre.y, webX: plan.centre.x, webY: plan.centre.y,
          wallX: plan.polygon[0].x, wallY: plan.polygon[0].y, webDistanceToWallPx: 0});
        critter.x = plan.centre.x; critter.y = plan.centre.y;
        applyWebSpawnRegionState(critter, context);
        initialiseSpiderWebWaitingState({critter, preset, webFeature: critter.localWebHome, currentTime: context.currentTime});
        applySpiderDisplayPosition(critter);
        placedCount++;
      }
      return Object.freeze({requestedPreferredCount: critters.length, placedCount});
    }

    const placements =
      createSpiderWebBiasedInitialPlacements({
        critters:
          context.critters,
        preset,
        environment:
          context.environment,
        populationLevel:
          context.populationLevel,
        sceneRect:
          context.sceneRect,
        currentTime:
          context.currentTime
      });

    for (
      const assignment of
      placements
    ) {
      const critter =
        assignment.critter;

      const feature =
        assignment.feature;

      critter.x =
        feature.x;

      critter.y =
        feature.y;

      critter.rotation =
        feature.rotation;

      applySpiderDisplayPosition(
        critter
      );

      initialiseSpiderWebWaitingState({
        critter,
        preset,
        webFeature:
          feature,
        currentTime:
          context.currentTime
      });
    }

    return Object.freeze({
      requestedPreferredCount:
        Math.round(
          (
            Array.isArray(
              context.critters
            )
              ? context.critters.length
              : 0
          ) *
          resolveUnitIntervalNumber(
            preset.webSpawnPreferenceChance,
            `${MODULE_TITLE} | webSpawnPreferenceChance`
          )
        ),
      placedCount:
        placements.length
    });
  }

  finaliseWarmupState(
    critter,
    context,
    details
  ) {
    const resumeTime =
      resolveWarmupResumeTime(
        details
      );

    rebaseSpiderWarmupTimestamps({
      critter,
      details,
      resumeTime
    });

    if (critter?.localWebHome && critter.localWebHomeLifecycle === (critter.lifecycle ?? 0)) {
      critter.x = critter.localWebHome.x; critter.y = critter.localWebHome.y;
      initialiseSpiderWebWaitingState({critter, preset: context?.preset ?? critter.preset ?? this.configuration,
        webFeature: critter.localWebHome, currentTime: resumeTime});
      applySpiderDisplayPosition(critter);
      return;
    }

    if (
      critter?.spiderMovementState ===
        "waiting" &&
      critter?.spiderWaitKind ===
        "web"
    ) {
      return;
    }

    const hadWebTarget =
      Boolean(
        critter?.spiderWebTargetWebId ||
        critter?.lastSpiderWebPreference
      );

    if (!hadWebTarget) {
      return;
    }

    clearSpiderWebTargetRuntimeState(
      critter
    );

    critter.lastSpiderWebPreference =
      null;

    critter.lastSpiderWallPreference =
      null;

    critter.steeringRate =
      0;

    critter.steeringRemainingMs =
      0;

    const preset =
      context?.preset ??
      critter?.preset ??
      this.configuration;

    const intervalMs =
      resolvePositiveNumber(
        preset.webBehaviourUpdateIntervalMs,
        `${MODULE_TITLE} | webBehaviourUpdateIntervalMs`
      );

    critter.spiderWebBehaviourNextUpdateAt =
      resumeTime +
      intervalMs *
      resolveInitialUpdatePhase(
        critter
      );
  }

  validateConfiguration() {
    super.validateConfiguration();

    validateSpiderBehaviourConfiguration(
      this.configuration,
      `Critter type "${this.typeId}"`
    );
  }

  validatePreset(
    preset
  ) {
    super.validatePreset(
      preset
    );

    validateSpiderBehaviourConfiguration(
      preset,
      `Spider preset "${String(preset?.id)}"`
    );
  }
}

export const SPIDER_CRITTER_TYPE =
  new SpiderCritterType();

/** Web placement replaces the sampled spawn, including its Confine exemption. */
function applyWebSpawnRegionState(critter, context) {
  const environment = context.environment;
  const index = context.regionRestrictionIndex ?? environment?.getRegionRestrictionIndex?.() ?? environment?.regionRestrictionIndex;
  const hierarchy = environment?.resolveRegionHierarchyAtPoint?.(critter) ??
    (index ? resolveRegionRestrictionAtPoint(index, critter.x, critter.y) : null);
  if (!hierarchy) return;
  const spawn = hierarchy.spawn?.matched === true;
  const free = spawn && hierarchy.restricted?.configuredTags?.length > 0 && hierarchy.allowed === false;
  critter.spawnRegionSpawn = spawn;
  critter.spawnRegionId = spawn ? hierarchy.spawn.matchingRegionIds[0] ?? null : null;
  critter.spawnRegionFree = free;
  critter.regionRestrictionFree = free;
}

function validateSpiderBehaviourConfiguration(
  values,
  contextLabel
) {
  if (
    values.behaviorProfile !==
    SPIDER_BEHAVIOR_PROFILE_ID
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel}.behaviorProfile must be "${SPIDER_BEHAVIOR_PROFILE_ID}".`
    );
  }

  for (const fieldName of [
    "wallAttractionRadiusPx",
    "cornerAttractionRadiusPx",
    "webAttractionRadiusPx",
    "webWallMaximumDistancePx",
    "webBehaviourUpdateIntervalMs",
    "webDestructionFleeDurationMs",
    "webDestructionFleeSpeedMultiplier",
    "webDestructionFleeTurnRateMultiplier",
    "wallWaitDistancePx",
    "cornerWaitDistancePx",
    "preyHuntRadiusPx",
    "preyEatRadiusPx",
    "webCapturedPreyEatRadiusPx",
    "webCapturedPreyHuntRadiusPx",
    "webSpawnTangentSpacingPx",
    "preyHuntSpeedMultiplier"
  ]) {
    resolvePositiveNumber(
      values[fieldName],
      `${contextLabel}.${fieldName}`
    );
  }

  for (const fieldName of [
    "wallAttractionStrength",
    "cornerAttractionStrength",
    "webAttractionStrength",
    "webDepartureCooldownMs",
    "cornerDepartureCooldownMs",
    "preyConsumedHiddenDurationMs",
    "fedSatiatedDurationMs"
  ]) {
    resolveNonNegativeFiniteNumber(
      values[fieldName],
      `${contextLabel}.${fieldName}`
    );
  }

  if (values.wallDepartureCooldownMs !== undefined) {
    resolveNonNegativeFiniteNumber(
      values.wallDepartureCooldownMs,
      `${contextLabel}.wallDepartureCooldownMs`
    );
  }

  if (
    typeof values.preferWebs !==
      "boolean"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel}.preferWebs must be a boolean.`
    );
  }

  for (const fieldName of [
    "wallWaitChancePerSecond",
    "cornerWaitChancePerSecond",
    "webLoiterContinuationChance",
    "webSpawnPreferenceChance"
  ]) {
    resolveUnitIntervalNumber(
      values[fieldName],
      `${contextLabel}.${fieldName}`
    );
  }

  for (const fieldName of [
    "webSpawnMaximumSpidersPerWeb",
    "webSpawnMaximumPerches"
  ]) {
    resolvePositiveInteger(
      values[fieldName],
      `${contextLabel}.${fieldName}`
    );
  }

  validateNumberRange(
    values.wallWaitDurationRangeMs,
    `${contextLabel}.wallWaitDurationRangeMs`,
    0
  );

  validateNumberRange(
    values.webWaitDurationRangeMs,
    `${contextLabel}.webWaitDurationRangeMs`,
    0
  );

  validateNumberRange(
    values.cornerWaitDurationRangeMs,
    `${contextLabel}.cornerWaitDurationRangeMs`,
    0
  );

  validateStringArray(
    values.preyTypeIds,
    `${contextLabel}.preyTypeIds`
  );
}


function resolveWarmupResumeTime(
  details
) {
  const value =
    Number(
      details?.resumeTime
    );

  return Number.isFinite(
    value
  )
    ? value
    : Date.now();
}

function rebaseSpiderWarmupTimestamps({
  critter,
  details,
  resumeTime
}) {
  if (
    !critter ||
    typeof critter !==
      "object"
  ) {
    return;
  }

  const simulatedFinalTime =
    Number(
      details?.finalTime
    );

  if (
    !Number.isFinite(
      simulatedFinalTime
    )
  ) {
    return;
  }

  const offset =
    resumeTime -
    simulatedFinalTime;

  for (const fieldName of [
    "spiderWebPreferenceCooldownUntil",
    "spiderCornerPreferenceCooldownUntil",
    "spiderHuntDecisionAt",
    "spiderWebBehaviourNextUpdateAt"
  ]) {
    const value =
      Number(
        critter[fieldName]
      );

    if (
      Number.isFinite(
        value
      ) &&
      value >
        0
    ) {
      critter[fieldName] =
        Math.max(
          0,
          value +
            offset
        );
    }
  }

  const satiatedUntil =
    Number(
      critter.motivation?.satiatedUntil
    );

  if (
    Number.isFinite(
      satiatedUntil
    ) &&
    critter.motivation &&
    typeof critter.motivation ===
      "object"
  ) {
    critter.motivation.satiatedUntil =
      Math.max(
        0,
        satiatedUntil +
          offset
      );
  }
}

function applySpiderDisplayPosition(
  critter
) {
  const sprite =
    critter?.sprite;

  if (
    !sprite ||
    sprite.destroyed ===
      true
  ) {
    return;
  }

  if (
    typeof sprite.position?.set ===
      "function"
  ) {
    sprite.position.set(
      critter.x,
      critter.y
    );
  }

  if ("x" in sprite) {
    sprite.x =
      critter.x;
  }

  if ("y" in sprite) {
    sprite.y =
      critter.y;
  }

  if ("rotation" in sprite) {
    // Home preparation can run after attachment. Match the renderer's preset
    // and current frame-set artwork offsets without changing simulation heading.
    const preset = critter.preset;
    const frameSetId = typeof critter.activeFrameSetId === "string"
      ? critter.activeFrameSetId : preset?.animation?.defaultFrameSetId;
    const frameSet = preset?.animation?.frameSets?.[frameSetId];
    const presetOffset = Number(preset?.spriteRotationOffset);
    const frameSetOffset = Number(frameSet?.spriteRotationOffset);
    sprite.rotation =
      critter.rotation +
      (Number.isFinite(presetOffset) ? presetOffset : 0) +
      (Number.isFinite(frameSetOffset) ? frameSetOffset : 0);
  }
}

function resolveInitialUpdatePhase(
  critter
) {
  const phase =
    Number(
      critter?.spiderWebBehaviourUpdatePhase
    );

  if (
    Number.isFinite(
      phase
    )
  ) {
    return Math.min(
      0.999999999,
      Math.max(
        0,
        phase
      )
    );
  }

  return 0.5;
}

function resolvePositiveInteger(
  value,
  contextLabel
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

  throw new TypeError(
    `${MODULE_TITLE} | ${contextLabel} must be a positive integer.`
  );
}

function resolvePositiveNumber(
  value,
  contextLabel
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

  throw new TypeError(
    `${MODULE_TITLE} | ${contextLabel} must be a positive finite number.`
  );
}

function resolveNonNegativeFiniteNumber(
  value,
  contextLabel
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

  throw new TypeError(
    `${MODULE_TITLE} | ${contextLabel} must be a non-negative finite number.`
  );
}

function resolveUnitIntervalNumber(
  value,
  contextLabel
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
      0 &&
    numericValue <=
      1
  ) {
    return numericValue;
  }

  throw new RangeError(
    `${MODULE_TITLE} | ${contextLabel} must be between 0 and 1.`
  );
}

function validateNumberRange(
  value,
  contextLabel,
  minimumAllowed
) {
  if (
    !Array.isArray(
      value
    ) ||
    value.length !==
      2
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a two-entry numeric array.`
    );
  }

  const firstValue =
    Number(
      value[0]
    );

  const secondValue =
    Number(
      value[1]
    );

  if (
    !Number.isFinite(
      firstValue
    ) ||
    !Number.isFinite(
      secondValue
    ) ||
    firstValue <
      minimumAllowed ||
    secondValue <
      minimumAllowed ||
    secondValue <
      firstValue
  ) {
    throw new RangeError(
      `${MODULE_TITLE} | ${contextLabel} must contain ordered finite values greater than or equal to ${minimumAllowed}.`
    );
  }
}

function validateStringArray(
  value,
  contextLabel
) {
  if (
    !Array.isArray(
      value
    ) ||
    value.length ===
      0
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a non-empty string array.`
    );
  }

  for (
    let index = 0;
    index < value.length;
    index += 1
  ) {
    if (
      typeof value[index] !==
        "string" ||
      value[index].trim().length ===
        0
    ) {
      throw new TypeError(
        `${MODULE_TITLE} | ${contextLabel}[${index}] must be a non-empty string.`
      );
    }
  }
}



