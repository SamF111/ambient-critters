// scripts/critters/base/MobileSpriteCritterType.js

import {isPopulationMovementContext} from "../../simulation/movement/populationMovementContext.js";
import {
  MODULE_TITLE
} from "../../module/moduleConstants.js";

import {
  createCritterLifecycleRandom
} from "../../util/seededRandom.js";

import {
  isPointAllowedByRegionRestriction,
  samplePointAllowedByRegionRestriction
} from "../../spatial/regionRestrictionIndex.js";

import {
  resolveAmbientCrittersFrame
} from "../../runtime/frame/AmbientCrittersFrame.js";

import {
  resolvePopulationEnvironmentReference,
  resolvePopulationServicesReference
} from "../../runtime/runtimeReferences.js";

import {
  CRITTER_LIFECYCLE_STATES
} from "../../critterState/critterLifecycle.js";

import {
  CritterType,
  DEATH_FRAME_MODES
} from "./CritterType.js";

/**
 * Shared runtime implementation for lightweight mobile sprite critters.
 *
 * This owns generic sprite state creation, respawn, placement, and update
 * context plumbing. Concrete species still own their behaviour state,
 * per-species validation, and movement decisions.
 */
export class MobileSpriteCritterType
  extends CritterType {
  constructor(
    configuration,
    options = {}
  ) {
    if (
      new.target ===
      MobileSpriteCritterType
    ) {
      throw new TypeError(
        `${MODULE_TITLE} | MobileSpriteCritterType is abstract and cannot be instantiated directly.`
      );
    }

    const safeOptions =
      options &&
      typeof options ===
        "object" &&
      !Array.isArray(
        options
      )
        ? options
        : {};

    const contextLabel =
      normaliseOptionalIdentifier(
        safeOptions.contextLabel
      ) ??
      new.target.name;

    if (
      !configuration ||
      typeof configuration !==
        "object" ||
      Array.isArray(
        configuration
      )
    ) {
      throw new TypeError(
        `${MODULE_TITLE} | ${contextLabel} requires a mobile sprite configuration object.`
      );
    }

    super({
      ...configuration,

      typeId:
        normaliseOptionalIdentifier(
          configuration.typeId ??
            safeOptions.typeId
        ),

      death:
        configuration.death ??
        safeOptions.death ??
        {
          frameMode:
            DEATH_FRAME_MODES.CURRENT
        },

      defaultRendering:
        configuration.defaultRendering ??
        safeOptions.defaultRendering,

      scaleSpeed:
        configuration.scaleSpeed ??
        safeOptions.scaleSpeed
    });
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
            this.getSharedMovementModel()
        },

        metadata: {
          typeId:
            this.typeId,

          presetId:
            preset.id,

          populationId:
            normaliseRequiredIdentifier(
              context.populationId ??
                preset.populationId ??
                preset.id,
              "populationId"
            ),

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
      },
      `Critter type "${this.typeId}" shared population state`
    );
  }

  getSharedMovementModel() {
    return "mobile-wander";
  }

  createGeneratedStateExtensions({
    index
  }) {
    void index;

    return {};
  }

  initialiseBehaviourState(
    critter,
    preset
  ) {
    void preset;

    return critter;
  }

  updateBehaviourState(
    critter,
    context
  ) {
    void critter;
    void context;

    return null;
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
    initialEntropySeed = null
  }) {
    this.validatePreset(
      preset
    );

    const validFrames =
      validateFrames(
        frames,
        preset,
        this.typeId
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
        sceneId ??
          runtime?.sceneId,
        "sceneId"
      );

    const validRespawnSeed =
      normaliseOptionalIdentifier(
        respawnSeed
      );

    const resolvedPopulationId =
      normaliseRequiredIdentifier(
        populationId ??
          population?.id ??
          population?.populationId ??
          population?.configuration?.id ??
          population?.configuration?.populationId ??
          sharedPopulationState?.metadata?.populationId ??
          preset.populationId ??
          preset.id,
        "populationId"
      );

    const stableCritterId =
      critterId ===
        null ||
      critterId ===
        undefined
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

    const generatedState =
      createGeneratedMobileSpriteState({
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
          this.resolvePlacementRestriction({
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

    configureMobileSprite(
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

      ...generatedState,
      ...this.createGeneratedStateExtensions({
        index:
          validIndex,
        preset,
        generatedState
      })
    };

    this.initialiseBehaviourState(
      critter,
      preset
    );

    applyMobileSpriteState(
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

    // Canonical animation contexts already own the population preparation and
    // frame-scoped caches. Copying one here discards its registered identity.
    if (isPopulationMovementContext(context)) {
      this.updateBehaviourState(critter, context);
      return;
    }

    const frame =
      resolveAmbientCrittersFrame(
        context
      );

    this.updateBehaviourState(
      critter,
      {
        ...context,

        runtime:
          context.runtime ??
          null,

        population:
          context.population ??
          null,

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
          context.preset ??
          critter.preset,

        frame,

        sceneRect:
          context.sceneRect ??
          frame?.sceneRect,

        deltaMS:
          context.deltaMS ??
          frame?.deltaMS,

        tokenMovementContext:
          context.tokenMovementContext ??
          frame?.tokenMovementContext,

        lightSources:
          context.lightSources ??
          frame?.lightSources ??
          null,

        sharedPopulationState:
          context.sharedPopulationState ??
          null,

        wallSegments:
          context.wallSegments ??
          frame?.wallSegments,

        wallPolicy:
          context.wallPolicy ??
          frame?.wallPolicy,

        wallContextSnapshot:
          context.wallContextSnapshot ??
          frame?.wallContextSnapshot ??
          context.population?.wallContextSnapshot ??
          frame?.population?.wallContextSnapshot,

        wallGeometryRevision:
          context.wallGeometryRevision ??
          frame?.wallGeometryRevision ??
          context.wallContextSnapshot?.wallGeometryRevision ??
          frame?.wallContextSnapshot?.wallGeometryRevision ??
          context.population?.wallContextSnapshot?.wallGeometryRevision ??
          frame?.population?.wallContextSnapshot?.wallGeometryRevision,

        regionRestrictionIndex:
          context.regionRestrictionIndex ??
          frame?.regionRestrictionIndex,

        regionRestrictionDiagnostics:
          context.regionRestrictionDiagnostics ??
          frame?.regionRestrictionDiagnostics ??
          null,

        regionRestrictionActive:
          context.regionRestrictionActive ??
          frame?.regionRestrictionActive,

        isMovementPointAllowed:
          context.isMovementPointAllowed ??
          frame?.isMovementPointAllowed,

        sampleAllowedRegionPoint:
          context.sampleAllowedRegionPoint ??
          frame?.sampleAllowedRegionPoint
      }
    );
  }

  resetForRespawn(
    critter,
    context = {}
  ) {
    validateExistingMobileSpriteState(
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
        context.frames ??
          critter.frames,
        preset,
        this.typeId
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
        context.lifecycle ??
          critter.lifecycle ??
          0,
        "lifecycle"
      );

    const validSceneId =
      normaliseRequiredIdentifier(
        context.sceneId ??
          context.runtime?.sceneId ??
          critter.sceneId,
        "sceneId"
      );

    const validRespawnSeed =
      normaliseOptionalIdentifier(
        context.respawnSeed ??
          critter.respawnSeed
      );

    const populationId =
      normaliseRequiredIdentifier(
        context.populationId ??
          context.population?.id ??
          context.population?.populationId ??
          context.population?.configuration?.id ??
          context.population?.configuration?.populationId ??
          context.sharedPopulationState?.metadata?.populationId ??
          preset.populationId ??
          critter.populationId ??
          preset.id,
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

    const generatedState =
      createGeneratedMobileSpriteState({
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
          this.resolvePlacementRestriction({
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
              context.squishProgress ??
              0,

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

        ...generatedState,
        ...this.createGeneratedStateExtensions({
          index:
            validIndex,
          preset,
          generatedState
        })
      }
    );

    this.initialiseBehaviourState(
      critter,
      preset
    );

    applyMobileSpriteState(
      critter
    );

    return critter;
  }

  validateConfiguration() {
    super.validateConfiguration();

    validateMobileSpriteConfiguration(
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

    validateMobileSpriteConfiguration(
      preset,
      `Preset "${String(preset?.id)}"`
    );
  }

  resolvePlacementRestriction({
    environment,
    services
  }) {
    return resolveMobileSpritePlacementRestriction({
      environment,
      services
    });
  }
}

function createGeneratedMobileSpriteState({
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

  const placement =
    sampleMobileSpritePlacement({
      sceneRect,
      random,
      placementRestriction
    });

  const baseSpeed =
    resolveMobileSpriteSpeed(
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

  const defaultAnimationFrameSet =
    resolveDefaultAnimationFrameSet(
      preset
    );

  const animationElapsedMs =
    randomRange(
      random,
      0,
      (
        Number(
          defaultAnimationFrameSet.frameCount
        ) /
        Number(
          defaultAnimationFrameSet.fps
        )
      ) *
        1000
    );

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
    visualAlpha:
      alpha,
    renderAlpha:
      alpha,
    animationElapsedMs,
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
    localNavigationRotation:
      null,
    localNavigationRemainingMs:
      0,
    localNavigationReason:
      null,
    localNavigationCollisionKey:
      null,
    localNavigationCollisionCount:
      0,
    lastLocalNavigation:
      null,
    localNavigationWallCandidates:
      null,
    localNavigationWallCandidateSource:
      null,
    localNavigationWallCandidateRevision:
      null,
    localNavigationWallCandidateX:
      null,
    localNavigationWallCandidateY:
      null,
    localNavigationWallCandidateRadiusPx:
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
    spawnIndex:
      index
  };
}

function sampleMobileSpritePlacement({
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
      ) &&
      isSampledPointAllowedByPlacementRestriction(
        spawnRegionPoint,
        placementRestriction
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
      ) &&
      isSampledPointAllowedByPlacementRestriction(
        restrictedPoint,
        placementRestriction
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

function resolveMobileSpritePlacementRestriction({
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

function isSampledPointAllowedByPlacementRestriction(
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
    typeof placementRestriction?.isSampledPointAllowed ===
      "function"
  ) {
    return placementRestriction.isSampledPointAllowed(
      point
    ) ===
      true;
  }

  return true;
}

function applyMobileSpriteState(
  critter
) {
  const sprite =
    critter.sprite;

  if (
    !sprite
  ) {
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

function configureMobileSprite(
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

function validateMobileSpriteConfiguration(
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
    values.hoverDurationRangeMs,
    `${contextLabel}.hoverDurationRangeMs`,
    0,
    true
  );

  validateNumericRange(
    values.flutterFrequencyHzRange,
    `${contextLabel}.flutterFrequencyHzRange`,
    0,
    false
  );

  validateNumericRange(
    values.flutterRotationRadiansRange,
    `${contextLabel}.flutterRotationRadiansRange`,
    0,
    true
  );

  resolvePositiveNumber(
    values.fleeRadiusPx,
    `${contextLabel}.fleeRadiusPx`
  );

  resolvePositiveNumber(
    values.fleeDurationMs,
    `${contextLabel}.fleeDurationMs`
  );

  resolvePositiveNumber(
    values.fleeSpeedMultiplier,
    `${contextLabel}.fleeSpeedMultiplier`
  );

  resolvePositiveNumber(
    values.fleeTurnRateMultiplier,
    `${contextLabel}.fleeTurnRateMultiplier`
  );

  resolveNonNegativeFiniteNumber(
    values.hoverSpeedMultiplier,
    `${contextLabel}.hoverSpeedMultiplier`
  );

  resolveNonNegativeFiniteNumber(
    values.wallAvoidanceRadiusPx,
    `${contextLabel}.wallAvoidanceRadiusPx`
  );

  resolveNonNegativeFiniteNumber(
    values.wallAvoidanceStrength,
    `${contextLabel}.wallAvoidanceStrength`
  );
}

function resolveDefaultAnimationFrameSet(
  preset
) {
  const presetLabel =
    String(
      preset?.id ??
        "mobile sprite"
    );

  const frameSets =
    preset?.animation?.frameSets;

  if (
    !frameSets ||
    typeof frameSets !==
      "object" ||
    Array.isArray(
      frameSets
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${presetLabel} preset requires animation.frameSets.`
    );
  }

  const defaultFrameSetId =
    normaliseRequiredIdentifier(
      preset?.animation?.defaultFrameSetId,
      `${presetLabel}.animation.defaultFrameSetId`
    );

  const defaultFrameSet =
    frameSets[defaultFrameSetId];

  if (
    !defaultFrameSet ||
    typeof defaultFrameSet !==
      "object"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${presetLabel} preset requires a valid default animation frame set.`
    );
  }

  return {
    frameCount:
      resolvePositiveNumber(
        defaultFrameSet.frameCount ??
          defaultFrameSet.frames?.length,
        `${presetLabel}.animation.frameSets.${defaultFrameSetId}.frameCount`
      ),
    fps:
      resolvePositiveNumber(
        defaultFrameSet.fps,
        `${presetLabel}.animation.frameSets.${defaultFrameSetId}.fps`
      )
  };
}

function validateFrames(
  frames,
  preset,
  typeId
) {
  if (
    !Array.isArray(
      frames
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${typeId} frames must be an array.`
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
      `${MODULE_TITLE} | ${typeId} preset requires a positive integer frameCount.`
    );
  }

  if (
    frames.length <
    frameCount
  ) {
    throw new RangeError(
      `${MODULE_TITLE} | ${typeId} preset expects ${frameCount} loaded frames but only ${frames.length} are available.`
    );
  }

  return frames;
}

function validateExistingMobileSpriteState(
  critter,
  expectedTypeId
) {
  if (
    !critter ||
    typeof critter !==
      "object"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${expectedTypeId} respawn requires an existing critter state.`
    );
  }

  if (
    critter.typeId !==
    expectedTypeId
  ) {
    throw new Error(
      `${MODULE_TITLE} | Critter "${String(critter.id)}" is not a ${expectedTypeId}.`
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
      `${MODULE_TITLE} | A Scene rectangle is required for mobile sprite critter placement.`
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
      `${MODULE_TITLE} | Mobile sprite critter Scene rectangle has invalid bounds.`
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

function resolveMobileSpriteSpeed(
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

