// scripts/critters/species/bats/BatCritterType.js

import {isPopulationMovementContext} from "../../../simulation/movement/populationMovementContext.js";
import {
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

import {
  createCritterLifecycleRandom
} from "../../../util/seededRandom.js";

import {
  samplePointAllowedByRegionRestriction,
  isPointAllowedByRegionRestriction
} from "../../../spatial/regionRestrictionIndex.js";

import {
  resolveAmbientCrittersFrame
} from "../../../runtime/frame/AmbientCrittersFrame.js";

import {
  resolvePopulationEnvironmentReference,
  resolvePopulationServicesReference
} from "../../../runtime/runtimeReferences.js";

import {
  CRITTER_LIFECYCLE_STATES
} from "../../../critterState/critterLifecycle.js";

import {
  CritterType,
  DEATH_FRAME_MODES
} from "../../base/CritterType.js";

import {
  BAT_CONFIG
} from "./batDefinition.js";

import {
  initialiseBatBehaviourState,
  updateBatBehaviourState
} from "./batBehaviour.js";

export const BAT_CRITTER_TYPE_ID =
  "bat";

/**
 * Bat implementation of the generic CritterType contract.
 */
export class BatCritterType
  extends CritterType {
  constructor(
    configuration = BAT_CONFIG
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
        `${MODULE_TITLE} | BatCritterType requires a bat configuration object.`
      );
    }

    super({
      ...configuration,

      typeId:
        BAT_CRITTER_TYPE_ID,

      death: {
        frameMode:
          DEATH_FRAME_MODES.CURRENT
      }
    });

    this.validateConfiguration();

    Object.freeze(
      this
    );
  }

  createSharedPopulationState(
    context = {}
  ) {
    const preset =
      context.preset ??
      this.configuration;

    this.validatePreset(
      preset
    );

    return this.normaliseSharedPopulationState(
      {
        trails:
          [],

        movement: {
          model:
            "wall-perch-glide"
        },

        metadata: {
          typeId:
            this.typeId,

          presetId:
            preset.id,

          populationId:
            normaliseRequiredIdentifier(
              context.populationId ?? preset.populationId ?? preset.id,
              "populationId"
            ),

          populationLevel:
            context.populationLevel ?? context.level ?? null,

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
      },
      "Bat shared population state"
    );
  }

  createState({
    runtime = null,
    sceneId = null,
    preset,
    frames,
    sceneRect,
    index,
    lifecycle = 0,
    respawnSeed = null,
    critterId = null,
    populationId = null,
    squishProgress = 0,
    population = null,
    environment = null,
    services = null,
    sharedPopulationState = null,
    populationLevel = null,
    initialEntropySeed = null
  }) {
    this.validatePreset(
      preset
    );

    const validFrames =
      validateFrames(
        frames,
        preset
      );

    const validSceneRect =
      normaliseSceneRectangle(
        sceneRect
      );

    const validIndex =
      normaliseNonNegativeInteger(
        index,
        "index"
      );

    const validLifecycle =
      normaliseNonNegativeInteger(
        lifecycle,
        "lifecycle"
      );

    const validSceneId =
      normaliseRequiredIdentifier(
        sceneId ?? runtime?.sceneId,
        "sceneId"
      );

    const validRespawnSeed =
      normaliseOptionalIdentifier(
        respawnSeed
      );

    const resolvedPopulationId =
      normaliseRequiredIdentifier(
        populationId ?? population?.id ?? population?.populationId ?? population?.configuration?.id ?? population?.configuration?.populationId ?? sharedPopulationState?.metadata?.populationId ?? preset.populationId ?? preset.id,
        "populationId"
      );

    const stableCritterId =
      critterId === null ||
      critterId === undefined
        ? `${resolvedPopulationId}-${validIndex}`
        : normaliseRequiredIdentifier(
            critterId,
            "critterId"
          );

    const placementEnvironment =
      resolvePopulationEnvironmentReference(
        {
          environment
        },
        population,
        runtime
      );

    const placementServices =
      resolvePopulationServicesReference(
        {
          services
        },
        population,
        runtime
      );

    const placementPopulationLevel =
      resolveBatPlacementPopulationLevel({
        populationLevel,
        sharedPopulationState,
        population,
        runtime,
        environment:
          placementEnvironment
      });

    const generatedState =
      createGeneratedBatState({
        sceneId:
          validSceneId,

        critterId:
          stableCritterId,

        preset,
        sceneRect:
          validSceneRect,

        index:
          validIndex,

        lifecycle:
          validLifecycle,

        respawnSeed:
          validRespawnSeed,

        initialEntropySeed,

        placementRestriction:
          resolveBatPlacementRestriction({
            environment:
              placementEnvironment,
            services:
              placementServices
          })
      });

    const pixi =
      requirePixi();

    const sprite =
      new pixi.Sprite(
        validFrames[
          generatedState.animationFrame
        ]
      );

    configureBatSprite(
      sprite
    );

    const critter = {
      id:
        stableCritterId,

      index:
        validIndex,

      typeId:
        this.typeId,

      populationId:
        resolvedPopulationId,

      critterType:
        this,

      preset,

      frames:
        validFrames,

      sprite,

      lifecycle:
        validLifecycle,

      lifecycleState:
        CRITTER_LIFECYCLE_STATES.ALIVE,

      respawnSeed:
        validRespawnSeed,

      deathRecord:
        null,

      squashPending:
        false,

      squashable:
        preset.squishable !==
        false,

      squishProgress:
        normaliseSquishProgress({
          value:
            squishProgress,

          threshold:
            this.getSquishThreshold(
              preset
            ),

          contextLabel:
            "squishProgress"
        }),

      viewportVisible:
        true,

      offscreenElapsedMs:
        0,

      ...generatedState
    };

    initialiseBatBehaviourState(
      critter,
      preset,
      {
        sceneRect:
          validSceneRect,

        populationLevel:
          placementPopulationLevel,

        environment:
          placementEnvironment,

        services:
          placementServices,

        wallSegments:
          resolvePlacementWallSegments({
            environment:
              placementEnvironment,
            services:
              placementServices
          })
      }
    );

    applyBatSpriteState(
      critter
    );

    return critter;
  }

  updateState(
    critter,
    context
  ) {
    if (
      !this.isAlive(
        critter
      )
    ) {
      return;
    }

    if (
      !context ||
      typeof context !==
        "object"
    ) {
      return;
    }

    if (isPopulationMovementContext(context)) {
      updateBatBehaviourState(critter, context);
      return;
    }

    const frame =
      resolveAmbientCrittersFrame(
        context
      );

    updateBatBehaviourState(
      critter,
      {
        runtime:
          context.runtime ?? null,

        critter,

        speciesFrameCache: context.speciesFrameCache,
        speciesProfiler: context.speciesProfiler,

        population:
          context.population ?? null,

        environment:
          resolvePopulationEnvironmentReference(
            context,
            frame
          ),

        services:
          resolvePopulationServicesReference(
            context,
            frame
          ),

        preset:
          context.preset ?? critter.preset,

        frame,

        sceneRect:
          context.sceneRect ?? frame?.sceneRect,

        deltaMS:
          context.deltaMS ?? frame?.deltaMS,

        currentTime:
          context.currentTime ?? frame?.currentTime,

        tokenMovementContext:
          context.tokenMovementContext ?? frame?.tokenMovementContext,

        perception:
          context.perception ?? null,

        getPerception:
          context.getPerception ?? null,

        perceptionCritters:
          context.perceptionCritters ?? null,

        sharedPopulationState:
          context.sharedPopulationState ?? null,

        populationLevel:
          context.populationLevel ??
          frame?.populationLevel ??
          context.population?.populationLevel ??
          critter.populationLevel ??
          null,

        wallContextSnapshot:
          context.wallContextSnapshot ??
          context.population?.wallContextSnapshot ??
          null
      }
    );
  }

  resetForRespawn(
    critter,
    context = {}
  ) {
    validateExistingBatState(
      critter,
      this.typeId
    );

    const preset =
      context.preset ??
      critter.preset;

    this.validatePreset(
      preset
    );

    const validFrames =
      validateFrames(
        context.frames ?? critter.frames,
        preset
      );

    const validSceneRect =
      normaliseSceneRectangle(
        context.sceneRect
      );

    const validIndex =
      normaliseNonNegativeInteger(
        critter.index,
        "critter.index"
      );

    const validLifecycle =
      normaliseNonNegativeInteger(
        context.lifecycle ?? critter.lifecycle ?? 0,
        "lifecycle"
      );

    const validSceneId =
      normaliseRequiredIdentifier(
        context.sceneId ?? context.runtime?.sceneId ?? critter.sceneId,
        "sceneId"
      );

    const validRespawnSeed =
      normaliseOptionalIdentifier(
        context.respawnSeed ?? critter.respawnSeed
      );

    const populationId =
      normaliseRequiredIdentifier(
        context.populationId ?? context.population?.id ?? context.population?.populationId ?? context.population?.configuration?.id ?? context.population?.configuration?.populationId ?? context.sharedPopulationState?.metadata?.populationId ?? preset.populationId ?? critter.populationId ?? preset.id,
        "populationId"
      );

    const placementEnvironment =
      resolvePopulationEnvironmentReference(
        context
      );

    const placementServices =
      resolvePopulationServicesReference(
        context
      );

    const placementPopulationLevel =
      resolveBatPlacementPopulationLevel({
        populationLevel:
          context.populationLevel,
        sharedPopulationState:
          context.sharedPopulationState,
        environment:
          placementEnvironment,
        critter
      });

    const generatedState =
      createGeneratedBatState({
        sceneId:
          validSceneId,

        critterId:
          critter.id,

        preset,
        sceneRect:
          validSceneRect,

        index:
          validIndex,

        lifecycle:
          validLifecycle,

        respawnSeed:
          validRespawnSeed,

        placementRestriction:
          resolveBatPlacementRestriction({
            environment:
              placementEnvironment,
            services:
              placementServices
          })
      });

    Object.assign(
      critter,
      {
        typeId:
          this.typeId,

        populationId,

        critterType:
          this,

        preset,

        frames:
          validFrames,

        lifecycle:
          validLifecycle,

        lifecycleState:
          CRITTER_LIFECYCLE_STATES.ALIVE,

        respawnSeed:
          validRespawnSeed,

        deathRecord:
          null,

        squashPending:
          false,

        squashable:
          preset.squishable !==
          false,

        squishProgress:
          normaliseSquishProgress({
            value:
              context.squishProgress ?? 0,

            threshold:
              this.getSquishThreshold(
                preset
              ),

            contextLabel:
              "squishProgress"
          }),

        viewportVisible:
          true,

        offscreenElapsedMs:
          0,

        ...generatedState
      }
    );

    initialiseBatBehaviourState(
      critter,
      preset,
      {
        sceneRect:
          validSceneRect,

        populationLevel:
          placementPopulationLevel,

        environment:
          placementEnvironment,

        services:
          placementServices,

        wallSegments:
          resolvePlacementWallSegments({
            environment:
              placementEnvironment,
            services:
              placementServices
          })
      }
    );

    applyBatSpriteState(
      critter
    );

    return critter;
  }

  validateConfiguration() {
    super.validateConfiguration();

    validateBatConfiguration(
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

    validateBatConfiguration(
      preset,
      `Bat preset "${String(preset?.id)}"`
    );
  }
}

export const BAT_CRITTER_TYPE =
  new BatCritterType();

function createGeneratedBatState({
  sceneId,
  critterId,
  preset,
  sceneRect,
  index,
  lifecycle,
  respawnSeed,
  initialEntropySeed = null,
  placementRestriction
}) {
  const random =
    createCritterLifecycleRandom({
      sceneId,
      critterId,
      lifecycle,
      respawnSeed,
      initialEntropySeed
    });

  const baseSpeed =
    resolveBatSpeed(
      preset,
      random
    );

  const baseTurnRate =
    resolvePositiveNumber(
      preset.turnRateRadiansPerSecond,
      "turnRateRadiansPerSecond"
    );

  const scale =
    randomRangeFromTuple(
      random,
      preset.scaleRange
    );

  const alpha =
    randomRangeFromTuple(
      random,
      preset.opacityRange
    );

  const animationFrame =
    randomInteger(
      random,
      0,
      Number(
        preset.frameCount
      ) -
        1
    );

  const placement =
    sampleBatPlacement({
      sceneRect,
      random,
      placementRestriction
    });

  return {
    sceneId,
    x:
      placement.x,
    y:
      placement.y,
    rotation:
      randomRange(
        random,
        -Math.PI,
        Math.PI
      ),
    random,
    baseSpeed,
    speed:
      baseSpeed,
    currentSpeed:
      baseSpeed,
    baseTurnRate,
    turnRate:
      baseTurnRate,
    currentTurnRate:
      baseTurnRate,
    scale,
    alpha,
    baseAlpha:
      alpha,
    initialAlpha:
      alpha,
    visualAlpha:
      alpha,
    renderAlpha:
      alpha,
    animationElapsedMs:
      0,
    animationFrame,
    displayedFrameIndex:
      animationFrame,
    animationOffset:
      animationFrame,
    paused:
      false,
    pauseRemainingMs:
      0,
    steeringRate:
      0,
    steeringRemainingMs:
      0,
    spawnRegionSpawn:
      placement.spawnRegionSpawn ===
        true,
    spawnRegionId:
      placement.spawnRegionId ??
      null,
    spawnRegionFree:
      placement.spawnRegionFree ===
        true,
    regionRestrictionFree:
      placement.regionRestrictionFree ===
        true,
    batSpawnIndex:
      index
  };
}

function sampleBatPlacement({
  sceneRect,
  random,
  placementRestriction
}) {
  if (
    typeof placementRestriction?.sampleSpawnRegionPoint ===
      "function"
  ) {
    const spawnRegionPoint =
      placementRestriction.sampleSpawnRegionPoint({
        random,
        sceneRect,
        maximumAttempts:
          96
      });

    if (
      isPointLike(
        spawnRegionPoint
      )
    ) {
      return Object.freeze({
        ...spawnRegionPoint,
        spawnRegionSpawn:
          true,
        spawnRegionId:
          spawnRegionPoint.regionId ??
          null,
        spawnRegionFree:
          spawnRegionPoint.regionRestrictionFree ===
            true,
        regionRestrictionFree:
          spawnRegionPoint.regionRestrictionFree ===
            true
      });
    }
  }

  if (
    placementRestriction?.active ===
      true &&
    placementRestriction.regionRestrictionIndex
  ) {
    const restrictedPoint =
      samplePointAllowedByRegionRestriction({
        index:
          placementRestriction.regionRestrictionIndex,
        random,
        sceneRect,
        maximumAttempts:
          96
      });

    if (
      isPointLike(
        restrictedPoint
      )
    ) {
      return restrictedPoint;
    }
  }

  for (
    let attempt = 0;
    attempt < 96;
    attempt += 1
  ) {
    const point = {
      x:
        randomRange(
          random,
          sceneRect.left,
          sceneRect.right
        ),
      y:
        randomRange(
          random,
          sceneRect.top,
          sceneRect.bottom
        )
    };

    if (
      isPointAllowedByPlacementRestriction(
        point,
        placementRestriction
      )
    ) {
      return point;
    }
  }

  return {
    x:
      (
        sceneRect.left +
        sceneRect.right
      ) /
      2,
    y:
      (
        sceneRect.top +
        sceneRect.bottom
      ) /
      2
  };
}

function resolveBatPlacementRestriction({
  environment,
  services
}) {
  const regionRestrictionService =
    services?.regionRestrictions ??
    null;

  const regionRestrictionIndex =
    environment?.getRegionRestrictionIndex?.() ??
    environment?.regionRestrictionIndex ??
    regionRestrictionService?.getRegionRestrictionIndex?.() ??
    null;

  const active =
    environment?.isRegionRestrictionActive?.() ??
    environment?.getRegionRestrictionDiagnostics?.()?.active ??
    environment?.regionRestrictionDiagnostics?.active ??
    regionRestrictionService?.isActive?.() ??
    regionRestrictionService?.getDiagnostics?.()?.active ??
    regionRestrictionIndex?.active ===
      true;

  const sampleSpawnRegionPoint =
    typeof environment?.sampleSpawnRegionPoint ===
      "function"
      ? environment.sampleSpawnRegionPoint.bind(
          environment
        )
      : typeof regionRestrictionService?.sampleSpawnRegionPoint ===
        "function"
        ? regionRestrictionService.sampleSpawnRegionPoint.bind(
            regionRestrictionService
          )
        : typeof services?.sampleSpawnRegionPoint ===
          "function"
          ? services.sampleSpawnRegionPoint.bind(
              services
            )
          : null;

  return {
    active:
      active ===
      true,

    regionRestrictionIndex,

    sampleSpawnRegionPoint,

    isPointAllowed:
      typeof environment?.isMovementPointAllowed ===
        "function"
        ? environment.isMovementPointAllowed.bind(
            environment
          )
        : typeof regionRestrictionService?.isMovementPointAllowed ===
          "function"
          ? regionRestrictionService.isMovementPointAllowed.bind(
              regionRestrictionService
            )
          : typeof environment?.isPointAllowedByRegionRestriction ===
            "function"
            ? environment.isPointAllowedByRegionRestriction.bind(
                environment
              )
            : typeof regionRestrictionService?.isPointAllowed ===
              "function"
              ? regionRestrictionService.isPointAllowed.bind(
                  regionRestrictionService
                )
              : null
  };
}

function isPointAllowedByPlacementRestriction(
  point,
  placementRestriction
) {
  if (
    !isPointLike(
      point
    )
  ) {
    return false;
  }

  if (
    placementRestriction?.active !==
      true
  ) {
    return true;
  }

  if (
    typeof placementRestriction.isPointAllowed ===
      "function"
  ) {
    return placementRestriction.isPointAllowed(
      point.x,
      point.y
    ) ===
      true;
  }

  return isPointAllowedByRegionRestriction(
    placementRestriction.regionRestrictionIndex,
    point.x,
    point.y
  );
}

function resolvePlacementWallSegments({
  environment,
  services
}) {
  void services;

  const populationWallSegments =
    environment?.wallContextSnapshot?.wallSegments;

  if (
    Array.isArray(
      populationWallSegments
    )
  ) {
    return populationWallSegments;
  }

  const candidates = [
    environment?.walls?.movement,
    environment?.wallSegments,
    typeof environment?.getMovementWalls ===
      "function"
      ? environment.getMovementWalls()
      : null
  ];

  for (const candidate of candidates) {
    if (
      Array.isArray(
        candidate
      ) &&
      candidate.length >
        0
    ) {
      return candidate;
    }
  }

  return [];
}

function resolveBatPlacementPopulationLevel({
  populationLevel = null,
  sharedPopulationState = null,
  population = null,
  runtime = null,
  environment = null,
  critter = null
}) {
  return populationLevel ??
    sharedPopulationState?.populationLevel ??
    sharedPopulationState?.metadata?.populationLevel ??
    environment?.wallContextSnapshot?.populationLevel ??
    environment?.populationLevel ??
    environment?.level ??
    population?.wallContextSnapshot?.populationLevel ??
    population?.populationLevel ??
    population?.level ??
    population?.sharedState?.populationLevel ??
    population?.sharedState?.metadata?.populationLevel ??
    population?.environment?.wallContextSnapshot?.populationLevel ??
    population?.environment?.populationLevel ??
    population?.environment?.level ??
    runtime?.populationLevel ??
    runtime?.levelAwareness?.populationLevel ??
    critter?.populationLevel ??
    null;
}

function applyBatSpriteState(
  critter
) {
  const sprite =
    critter.sprite;

  if (!sprite) {
    return;
  }

  sprite.x =
    critter.x;

  sprite.y =
    critter.y;

  sprite.rotation =
    critter.rotation +
    resolveFiniteNumber(
      critter.preset?.spriteRotationOffset,
      0
    );

  if (
    sprite.scale &&
    typeof sprite.scale.set ===
      "function"
  ) {
    sprite.scale.set(
      critter.scale
    );
  }

  sprite.alpha =
    critter.alpha;
}

function configureBatSprite(
  sprite
) {
  if (
    sprite.anchor &&
    typeof sprite.anchor.set ===
      "function"
  ) {
    sprite.anchor.set(
      0.5
    );
  }

  sprite.interactive =
    false;

  sprite.interactiveChildren =
    false;

  sprite.eventMode =
    "none";
}

function validateBatConfiguration(
  values,
  contextLabel
) {
  resolvePositiveNumber(
    values.baseSpeedPxPerSecond,
    `${contextLabel}.baseSpeedPxPerSecond`
  );

  validateNumericRange(
    values.speedRange,
    `${contextLabel}.speedRange`,
    0,
    false
  );

  resolvePositiveNumber(
    values.turnRateRadiansPerSecond,
    `${contextLabel}.turnRateRadiansPerSecond`
  );

  validateNumericRange(
    values.perchDurationRangeMs,
    `${contextLabel}.perchDurationRangeMs`,
    0,
    true
  );

  normaliseRequiredIdentifier(
    values.roostRegionTag,
    `${contextLabel}.roostRegionTag`
  );

  resolveProbability(
    values.roostPreferenceChance,
    `${contextLabel}.roostPreferenceChance`
  );

  resolveNonNegativeFiniteNumber(
    values.perchWallOffsetPx,
    `${contextLabel}.perchWallOffsetPx`
  );

  resolveNonNegativeFiniteNumber(
    values.perchWallEndpointPaddingPx,
    `${contextLabel}.perchWallEndpointPaddingPx`
  );

  resolveNonNegativeFiniteNumber(
    values.glideArrivalRadiusPx,
    `${contextLabel}.glideArrivalRadiusPx`
  );

  validateNumericRange(
    values.glideFlutterFrequencyHzRange,
    `${contextLabel}.glideFlutterFrequencyHzRange`,
    0,
    true
  );

  resolveNonNegativeFiniteNumber(
    values.glideFlutterAngleRadians,
    `${contextLabel}.glideFlutterAngleRadians`
  );

  resolveNonNegativeFiniteNumber(
    values.glideFlutterSpeedVariation,
    `${contextLabel}.glideFlutterSpeedVariation`
  );

  resolveNonNegativeFiniteNumber(
    values.glideFlutterFadeDistancePx,
    `${contextLabel}.glideFlutterFadeDistancePx`
  );

  resolveNonNegativeFiniteNumber(
    values.glideBankAngleRadians,
    `${contextLabel}.glideBankAngleRadians`
  );

  resolveNonNegativeFiniteNumber(
    values.glideMomentumTurnRateMultiplier,
    `${contextLabel}.glideMomentumTurnRateMultiplier`
  );

  resolveNonNegativeFiniteNumber(
    values.glideFlapChancePerSecond,
    `${contextLabel}.glideFlapChancePerSecond`
  );

  resolveNonNegativeFiniteNumber(
    values.glideTurnFlapChancePerSecond,
    `${contextLabel}.glideTurnFlapChancePerSecond`
  );

  resolveNonNegativeFiniteNumber(
    values.glideTurnFlapThresholdRadians,
    `${contextLabel}.glideTurnFlapThresholdRadians`
  );

  resolveNonNegativeFiniteNumber(
    values.glideDartFlapChancePerSecond,
    `${contextLabel}.glideDartFlapChancePerSecond`
  );

  resolveNonNegativeFiniteNumber(
    values.glideDartChancePerSecond,
    `${contextLabel}.glideDartChancePerSecond`
  );

  validateNumericRange(
    values.glideDartDurationRangeMs,
    `${contextLabel}.glideDartDurationRangeMs`,
    0,
    true
  );

  validateNumericRange(
    values.glideDartSpeedMultiplierRange,
    `${contextLabel}.glideDartSpeedMultiplierRange`,
    0,
    false
  );

  validateNumericRange(
    values.glideDartHeadingJitterRadiansRange,
    `${contextLabel}.glideDartHeadingJitterRadiansRange`,
    -Math.PI,
    true
  );

  resolveNonNegativeFiniteNumber(
    values.navigationRouteLookaheadPx,
    `${contextLabel}.navigationRouteLookaheadPx`
  );

  resolvePositiveNumber(
    values.navigationRouteGridSizePx,
    `${contextLabel}.navigationRouteGridSizePx`
  );

  resolvePositiveNumber(
    values.navigationRouteMaximumExpansions,
    `${contextLabel}.navigationRouteMaximumExpansions`
  );

  resolvePositiveNumber(
    values.navigationRouteMaximumVisibilityPoints,
    `${contextLabel}.navigationRouteMaximumVisibilityPoints`
  );

  resolvePositiveNumber(
    values.navigationRouteMaximumWaypoints,
    `${contextLabel}.navigationRouteMaximumWaypoints`
  );

  resolveNonNegativeFiniteNumber(
    values.navigationRoutePortalMaximumGapPx,
    `${contextLabel}.navigationRoutePortalMaximumGapPx`
  );

  resolveProbability(
    values.glideTargetWallChance,
    `${contextLabel}.glideTargetWallChance`
  );

  validateBoolean(
    values.allowOffscreenGlide,
    `${contextLabel}.allowOffscreenGlide`
  );

  resolveProbability(
    values.offscreenGlideChance,
    `${contextLabel}.offscreenGlideChance`
  );

  validateNumericRange(
    values.offscreenGlideDistanceRangePx,
    `${contextLabel}.offscreenGlideDistanceRangePx`,
    0,
    true
  );

  validateStringArray(
    values.preyTypeIds,
    `${contextLabel}.preyTypeIds`
  );

  resolveNonNegativeFiniteNumber(
    values.preyHuntRadiusPx,
    `${contextLabel}.preyHuntRadiusPx`
  );

  resolveNonNegativeFiniteNumber(
    values.preyForageRadiusPx,
    `${contextLabel}.preyForageRadiusPx`
  );

  resolveNonNegativeFiniteNumber(
    values.preyEatRadiusPx,
    `${contextLabel}.preyEatRadiusPx`
  );

  resolvePositiveNumber(
    values.preyHuntSpeedMultiplier,
    `${contextLabel}.preyHuntSpeedMultiplier`
  );

  resolveNonNegativeFiniteNumber(
    values.preyConsumedHiddenDurationMs,
    `${contextLabel}.preyConsumedHiddenDurationMs`
  );

  resolveNonNegativeFiniteNumber(
    values.fedSatiatedDurationMs,
    `${contextLabel}.fedSatiatedDurationMs`
  );

  resolveNonNegativeFiniteNumber(
    values.tokenApproachRadiusPx,
    `${contextLabel}.tokenApproachRadiusPx`
  );

  resolveNonNegativeFiniteNumber(
    values.tokenApproachMinimumMovementPx,
    `${contextLabel}.tokenApproachMinimumMovementPx`
  );

  resolveNonNegativeFiniteNumber(
    values.tokenApproachMinimumSpeedPxPerSecond,
    `${contextLabel}.tokenApproachMinimumSpeedPxPerSecond`
  );
}

function validateFrames(
  frames,
  preset
) {
  if (
    !Array.isArray(
      frames
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | Bat frames must be an array.`
    );
  }

  const frameCount =
    Number(
      preset?.frameCount
    );

  if (
    !Number.isInteger(
      frameCount
    ) ||
    frameCount <=
      0
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | Bat preset requires a positive integer frameCount.`
    );
  }

  if (
    frames.length <
    frameCount
  ) {
    throw new RangeError(
      `${MODULE_TITLE} | Bat preset expects ${frameCount} loaded frames but only ${frames.length} are available.`
    );
  }

  return frames;
}

function validateExistingBatState(
  critter,
  expectedTypeId
) {
  if (
    !critter ||
    typeof critter !==
      "object"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | Bat respawn requires an existing critter state.`
    );
  }

  if (
    critter.typeId !==
    expectedTypeId
  ) {
    throw new Error(
      `${MODULE_TITLE} | Critter "${String(critter.id)}" is not a bat.`
    );
  }

  normaliseRequiredIdentifier(
    critter.id,
    "critter.id"
  );

  normaliseNonNegativeInteger(
    critter.index,
    "critter.index"
  );

  if (
    !critter.sprite ||
    critter.sprite.destroyed ===
      true
  ) {
    throw new Error(
      `${MODULE_TITLE} | Critter "${String(critter.id)}" has no usable sprite for respawn.`
    );
  }
}

function normaliseSceneRectangle(
  sceneRect
) {
  if (
    !sceneRect ||
    typeof sceneRect !==
      "object"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | A Scene rectangle is required for bat placement.`
    );
  }

  const left =
    resolveFiniteNumber(
      sceneRect.left,
      sceneRect.x,
      0
    );

  const top =
    resolveFiniteNumber(
      sceneRect.top,
      sceneRect.y,
      0
    );

  const right =
    resolveFiniteNumber(
      sceneRect.right,
      Number.isFinite(
        Number(
          sceneRect.width
        )
      )
        ? left +
          Number(
            sceneRect.width
          )
        : null,
      null
    );

  const bottom =
    resolveFiniteNumber(
      sceneRect.bottom,
      Number.isFinite(
        Number(
          sceneRect.height
        )
      )
        ? top +
          Number(
            sceneRect.height
          )
        : null,
      null
    );

  if (
    !Number.isFinite(
      left
    ) ||
    !Number.isFinite(
      top
    ) ||
    !Number.isFinite(
      right
    ) ||
    !Number.isFinite(
      bottom
    ) ||
    right <=
      left ||
    bottom <=
      top
  ) {
    throw new RangeError(
      `${MODULE_TITLE} | Bat Scene rectangle has invalid bounds.`
    );
  }

  return Object.freeze({
    left,
    top,
    right,
    bottom,
    width:
      right -
      left,
    height:
      bottom -
      top
  });
}

function resolveBatSpeed(
  preset,
  random
) {
  if (
    Array.isArray(
      preset.speedRange
    ) &&
    preset.speedRange.length ===
      2
  ) {
    return randomRangeFromTuple(
      random,
      preset.speedRange
    );
  }

  return resolvePositiveNumber(
    preset.baseSpeedPxPerSecond,
    "baseSpeedPxPerSecond"
  );
}

function normaliseSquishProgress({
  value,
  threshold,
  contextLabel
}) {
  const progress =
    normaliseNonNegativeInteger(
      value,
      contextLabel
    );

  if (
    progress >
    threshold
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} cannot exceed the active squish threshold ${threshold}.`
    );
  }

  return progress;
}

function isPointLike(
  value
) {
  return Boolean(
    value &&
    typeof value ===
      "object" &&
    Number.isFinite(
      Number(
        value.x
      )
    ) &&
    Number.isFinite(
      Number(
        value.y
      )
    )
  );
}

function requirePixi() {
  const pixi =
    globalThis.PIXI;

  if (
    !pixi ||
    typeof pixi.Sprite !==
      "function"
  ) {
    throw new Error(
      `${MODULE_TITLE} | PIXI.Sprite is not available.`
    );
  }

  return pixi;
}

function randomRangeFromTuple(
  random,
  range
) {
  validateNumericRange(
    range,
    "random range",
    0,
    true
  );

  return randomRange(
    random,
    Number(
      range[0]
    ),
    Number(
      range[1]
    )
  );
}

function randomRange(
  random,
  minimum,
  maximum
) {
  const unit =
    typeof random ===
      "function"
      ? Number(
          random()
        )
      : Math.random();

  const safeUnit =
    Number.isFinite(
      unit
    )
      ? clamp(
          unit,
          0,
          0.999999999
        )
      : 0;

  return minimum +
    (
      maximum -
      minimum
    ) *
    safeUnit;
}

function randomInteger(
  random,
  minimum,
  maximum
) {
  return Math.floor(
    randomRange(
      random,
      minimum,
      maximum +
        1
    )
  );
}

function normaliseRequiredIdentifier(
  value,
  contextLabel
) {
  if (
    typeof value !==
      "string"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a non-empty string.`
    );
  }

  const identifier =
    value.trim();

  if (
    identifier.length ===
      0
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a non-empty string.`
    );
  }

  return identifier;
}

function normaliseOptionalIdentifier(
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

  if (
    typeof value !==
      "string" &&
    typeof value !==
      "number"
  ) {
    return null;
  }

  const identifier =
    String(
      value
    ).trim();

  return identifier.length >
    0
    ? identifier
    : null;
}

function normaliseNonNegativeInteger(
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
    numericValue >=
      0
  ) {
    return numericValue;
  }

  throw new TypeError(
    `${MODULE_TITLE} | ${contextLabel} must be a non-negative integer.`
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

function resolveProbability(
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
    `${MODULE_TITLE} | ${contextLabel} must be a finite number from 0 to 1.`
  );
}

function validateBoolean(
  value,
  contextLabel
) {
  if (
    typeof value !==
      "boolean"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be boolean.`
    );
  }
}

function validateNumericRange(
  value,
  contextLabel,
  minimumAllowed,
  allowMinimumZero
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
    (
      allowMinimumZero !==
        true &&
      (
        firstValue ===
          0 ||
        secondValue ===
          0
      )
    ) ||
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
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a string array.`
    );
  }

  for (
    let index = 0;
    index < value.length;
    index += 1
  ) {
    normaliseRequiredIdentifier(
      value[index],
      `${contextLabel}[${index}]`
    );
  }
}

function resolveFiniteNumber(
  ...values
) {
  for (
    const value of
    values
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

  return null;
}

function clamp(
  value,
  minimum,
  maximum
) {
  return Math.min(
    maximum,
    Math.max(
      minimum,
      value
    )
  );
}
