// scripts/rendering/animation/renderState.js
import {getClientDensityAlpha, isClientDensitySuppressed} from "./clientPopulationPolicy.js";

/**
 * Purpose
 *
 * This module applies per-frame render-only state to visible critter sprites.
 * It owns transform, texture, alpha, visibility, hit-reaction scale, and
 * render-layer handoff during animation; it does not update behaviour,
 * lifecycle authority, movement, or Foundry documents.
 */

import { resolveCritterRenderElevation } from "../renderer/critter/elevationState.js";
import { getVisionRefreshRevision, hasCurrentInitialCritterVision } from "../../foundry/visionRefreshState.js";

import {
  reportDiagnostic
} from "../../diagnostics/diagnosticReporter.js";

import {
  clamp,
  hasFiniteStoredNumber,
  resolveFiniteNumber
} from "./numberUtils.js";

import {
  isCritterAliveForSimulation,
  resolveBaseCritterAlpha
} from "./lifecycleState.js";

import {
  resolveConfirmedHitScaleMultiplier
} from "./hitReaction.js";

import {
  resolveCritterInitialRevealMultiplier
} from "../renderer/critter/alphaState.js";

import {
  isUsableCritter
} from "./validation.js";

import {
  resolveCritterPreset
} from "../renderer/critter/presetFrames.js";

import {
  applyCritterSpritesheetAnimation
} from "./spritesheetState.js";

import {
  resolveCritterRenderPose
} from "./renderPoseState.js";

import {
  createPopulationLevelVisibilitySnapshot
} from "../../spatial/levelAwareness.js";

import {
  applyCritterSpriteDepth,
  createCritterSpriteDepthContext
} from "../renderer/critter/depthApplication.js";

import {
  applyCritterRegionVisibility,
  createRegionVisibilityRenderContext,
  finaliseRegionVisibilityRenderContext
} from "../renderer/critter/regionVisibility.js";

import {
  isContainerRegionOcclusionMaskPrepared
} from "../renderer/critter/regionOcclusionMask.js";

import {
  applyCritterAppearanceEffects,
  resolveCritterOpacityMultiplier
} from "../renderer/critter/appearanceEffects.js";

import {
  applyFrozenDeathTexture
} from "../renderer/critter/deathTexture.js";

import {
  setSpritePosition,
  setSpriteScale
} from "../renderer/sprite/spriteTransform.js";

import {
  applyCritterTypeSpriteEffects
} from "../renderer/critter/spriteApplication.js";

import {
  isCanvasPointVisibleToCurrentUser,
  isCanvasVisionUnrestrictedForCurrentUser,
  resolveSceneTokenVisionEnabled
} from "../../foundry/foundryCompatibility.js";

import {
  beginRenderProfilerCritter,
  completeRenderProfilerExactPhase,
  completeRenderProfilerPass,
  completeRenderProfilerSampledPhase,
  configureRenderProfilerCritterCount,
  createRenderProfilerPassContext,
  readRenderProfilerTime,
  recordRenderProfilerCounter
} from "./renderProfiler.js";

import {
  getRuntimeProfilerHeldVisionSetCaptureId
} from "../../diagnostics/runtimeProfiler.js";

const VISION_VISIBILITY_CHECK_FPS = 1;
const VISION_VISIBILITY_CHECK_INTERVAL_MS =
  1000 /
  VISION_VISIBILITY_CHECK_FPS;
const VISION_MOVEMENT_RECHECK_MINIMUM_INTERVAL_MS = 100;
const VISION_MOVEMENT_RECHECK_DISTANCE_PX = 24;
const VISION_MOVEMENT_RECHECK_DISTANCE_SQUARED =
  VISION_MOVEMENT_RECHECK_DISTANCE_PX *
  VISION_MOVEMENT_RECHECK_DISTANCE_PX;

const visionVisibilityStateByCritter =
  new WeakMap();

const visionVisibilityModeByRuntime =
  new WeakMap();

const spriteElevationStateByReference =
  new WeakMap();

const heldVisionSetStateByRuntime =
  new WeakMap();

/**
 * Apply transforms, optional confirmed-hit reactions, opacity, and visibility
 * to every critter that is currently inside the extended viewport.
 *
 * Render application is deliberately separate from behaviour simulation. It
 * updates only PIXI display state and does not mutate coordinates, movement
 * state, lifecycle records, durability, or any authoritative Scene data.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {number} currentTime - Current timestamp.
 */
export function applyVisibleCritterRenderStates(
  runtime,
  currentTime,
  spritesheetRefreshState = null,
  profilerFrame = null,
  holdAnimationState = false
) {
  const renderProfilerContext =
    createRenderProfilerPassContext(
      profilerFrame
    );

  const passSetupStartedAt =
    renderProfilerContext
      ? readRenderProfilerTime(
          renderProfilerContext
        )
      : 0;

  const regionVisibilityContext =
    createRegionVisibilityRenderContext(
      runtime
    );

  const visionVisibilityContext =
    createVisionVisibilityRenderContext(
      runtime
    );

  const sourceRenderCritters =
    resolveRuntimeRenderCritters(
      runtime
    );

  const heldVisionSetState =
    resolveRuntimeHeldVisionSetState(
      runtime,
      sourceRenderCritters
    );

  const renderCritters =
    heldVisionSetState?.critters ??
    sourceRenderCritters;

  const depthContext = createCritterSpriteDepthContext(runtime);

  configureRenderProfilerCritterCount(
    renderProfilerContext,
    renderCritters.length
  );

  if (renderProfilerContext) {
    completeRenderProfilerExactPhase({
      context:
        renderProfilerContext,
      phaseName:
        "passSetup",
      startedAt:
        passSetupStartedAt
    });
  }

  const result = {
    inspectedCritterCount:
      0,
    usableCritterCount:
      0,
    appliedCritterCount:
      0,
    suppressedCritterCount:
      0,
    sourceRenderCritterCount:
      sourceRenderCritters.length,
    heldVisionSetActive:
      heldVisionSetState !==
        null,
    heldVisionSetCritterCount:
      heldVisionSetState?.critters.length ??
      0,
    profiler:
      null
  };

  try {
    for (const critter of renderCritters) {
      result.inspectedCritterCount +=
        1;

      const renderProfilerSampled =
        renderProfilerContext
          ? beginRenderProfilerCritter(
              renderProfilerContext
            )
          : false;

      if (
        !isUsableCritter(critter)
      ) {
        continue;
      }

      result.usableCritterCount +=
        1;

      if (
        critter.viewportVisible !== true ||
        critter.sceneRenderVisible === false ||
        critter.renderLodVisible === false ||
        critter.visibleByLevel === false
      ) {
        suppressCritterRenderArtifacts({
          runtime,
          critter,
          currentTime,
          renderProfilerContext,
          renderProfilerSampled
        });

        result.suppressedCritterCount +=
          1;

        continue;
      }

      const applied =
        applyCritterRenderState(
          runtime,
          critter,
          currentTime,
          regionVisibilityContext,
          visionVisibilityContext,
          spritesheetRefreshState,
          renderProfilerContext,
          renderProfilerSampled,
          holdAnimationState,
          depthContext
        );

      if (applied) {
        result.appliedCritterCount +=
          1;
      } else {
        result.suppressedCritterCount +=
          1;
      }
    }
  } finally {
    const passFinaliseStartedAt =
      renderProfilerContext
        ? readRenderProfilerTime(
            renderProfilerContext
          )
        : 0;

    finaliseRegionVisibilityRenderContext(
      regionVisibilityContext
    );

    if (renderProfilerContext) {
      completeRenderProfilerExactPhase({
        context:
          renderProfilerContext,
        phaseName:
          "passFinalise",
        startedAt:
          passFinaliseStartedAt
      });

      result.profiler =
        completeRenderProfilerPass(
          renderProfilerContext
        );
    }
  }

  return result;
}



/**
 * Resolve the render-only collection maintained by viewportState.js.
 *
 * Direct tests and legacy callers without the collection retain the original
 * full-population fallback.
 *
 * @param {object|null} runtime - Runtime owner.
 * @returns {object[]} Critters to inspect during this render pass.
 */
function resolveRuntimeRenderCritters(
  runtime
) {
  if (
    Array.isArray(
      runtime?.renderActiveCritters
    )
  ) {
    return runtime.renderActiveCritters;
  }

  return Array.isArray(
    runtime?.critters
  )
    ? runtime.critters
    : [];
}

/**
 * Resolve the fixed vision-visible subset used by the profiler-only A/B mode.
 *
 * The snapshot is created once per capture from the already maintained render
 * collection. Hidden members are not reconsidered during the capture, which
 * intentionally measures the maximum saving available from avoiding their
 * cached per-frame render traversal. Ordinary rendering deletes the diagnostic
 * state immediately and continues to use the complete render-active set.
 *
 * @param {object|null} runtime - Runtime owner.
 * @param {object[]} sourceRenderCritters - Current viewport/level/LOD set.
 * @returns {object|null} Held subset state or null in normal mode.
 */
function resolveRuntimeHeldVisionSetState(
  runtime,
  sourceRenderCritters
) {
  if (
    !runtime ||
    typeof runtime !==
      "object"
  ) {
    return null;
  }

  const captureId =
    getRuntimeProfilerHeldVisionSetCaptureId(
      runtime
    );

  if (captureId ===
    null) {
    heldVisionSetStateByRuntime.delete(
      runtime
    );

    return null;
  }

  const existingState =
    heldVisionSetStateByRuntime.get(
      runtime
    ) ??
    null;

  if (
    existingState?.captureId ===
      captureId
  ) {
    return existingState;
  }

  const critters =
    [];

  for (const critter of sourceRenderCritters) {
    if (
      !isUsableCritter(
        critter
      ) ||
      critter.viewportVisible !==
        true ||
      critter.sceneRenderVisible ===
        false ||
      critter.renderLodVisible ===
        false ||
      critter.visibleByLevel ===
        false ||
      critter.visibleByVision ===
        false
    ) {
      continue;
    }

    critters.push(
      critter
    );
  }

  const state = {
    captureId,
    sourceCritterCount:
      sourceRenderCritters.length,
    critters
  };

  heldVisionSetStateByRuntime.set(
    runtime,
    state
  );

  return state;
}

/**
 * Apply one critter's position, rotation, optional confirmed-hit scale
 * reaction, death texture, alpha, and visibility.
 *
 * Reactions are render-only. They never alter critter coordinates, movement
 * state, durability, lifecycle, collision, or authoritative data.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {object} critter - Mutable local critter state.
 * @param {number} [currentTime=Date.now()] - Current timestamp.
 */
export function applyCritterRenderState(
  runtime,
  critter,
  currentTime = Date.now(),
  regionVisibilityContext = null,
  visionVisibilityContext = null,
  spritesheetRefreshState = null,
  renderProfilerContext = null,
  renderProfilerSampled = false,
  holdAnimationState = false,
  depthContext
) {
  const sprite =
    critter.sprite;

  if (
    critter?.viewportVisible !==
      true ||
    isClientDensitySuppressed(critter) ||
    critter?.sceneRenderVisible ===
      false
  ) {
    suppressCritterRenderArtifacts({
      runtime,
      critter,
      currentTime,
      renderProfilerContext,
      renderProfilerSampled
    });

    return false;
  }

  const hasPopulationVisibilitySnapshot =
    typeof critter.levelVisibilityRelation ===
      "string" &&
    typeof critter.visibleByLevel ===
      "boolean";

  critter.visibleByLevel =
    hasPopulationVisibilitySnapshot
      ? critter.visibleByLevel
      : resolveCritterVisibleByLevel(
          runtime,
          critter
        );

  if (critter.visibleByLevel === false) {
    critter.visibleByVision =
      true;

    suppressCritterRenderArtifacts({
      runtime,
      critter,
      currentTime,
      renderProfilerContext,
      renderProfilerSampled
    });

    return false;
  }

  if (
    critter.renderLodVisible ===
      false
  ) {
    suppressCritterRenderArtifacts({
      runtime,
      critter,
      currentTime,
      renderProfilerContext,
      renderProfilerSampled
    });

    return false;
  }

  /*
   * Resolve whole-sprite visibility before touching PIXI transforms, textures,
   * filters, depth, or species effects. Constrained token vision can reject a
   * large share of the viewport population, so doing this first avoids work
   * that cannot contribute to the current frame.
   */
  const visionStartedAt =
    renderProfilerSampled
      ? readRenderProfilerTime(
          renderProfilerContext
        )
      : 0;

  // Sight and drawing must use the same anchor. During interpolation the
  // simulation endpoint can be visible while the displayed sprite is behind
  // a wall, even when the endpoint has not moved since the previous frame.
  const renderPose = resolveCritterRenderPose(critter, currentTime);

  const visibleByVision =
    resolveRenderPassVisionVisibility({
      runtime,
      critter,
      currentTime,
      renderPose,
      visionVisibilityContext,
      renderProfilerContext
    });

  if (renderProfilerSampled) {
    completeRenderProfilerSampledPhase({
      context:
        renderProfilerContext,
      sampled:
        renderProfilerSampled,
      phaseName:
        "vision",
      startedAt:
        visionStartedAt
    });
  }

  if (
    critter.visibleByVision !==
      visibleByVision
  ) {
    critter.visibleByVision =
      visibleByVision;
  }

  if (!visibleByVision) {
    suppressCritterRenderArtifacts({
      runtime,
      critter,
      currentTime,
      renderProfilerContext,
      renderProfilerSampled
    });

    return false;
  }

  /*
   * Alpha suppression is also resolved before transforms. A zero-alpha critter
   * cannot contribute pixels, and its complete sprite state will be refreshed
   * from current runtime values when it becomes visible again.
   */
  const alphaStartedAt =
    renderProfilerSampled
      ? readRenderProfilerTime(
          renderProfilerContext
        )
      : 0;

  const renderAlpha =
    resolveCritterRenderAlpha(
      critter,
      currentTime
    );

  if (renderProfilerSampled) {
    completeRenderProfilerSampledPhase({
      context:
        renderProfilerContext,
      sampled:
        renderProfilerSampled,
      phaseName:
        "alpha",
      startedAt:
        alphaStartedAt
    });
  }

  if (renderAlpha <= 0) {
    if (
      sprite.alpha !==
        renderAlpha
    ) {
      sprite.alpha =
        renderAlpha;

      if (renderProfilerContext) {
        recordRenderProfilerCounter(
          renderProfilerContext,
          "alphaWriteCount"
        );
      }
    }

    suppressCritterRenderArtifacts({
      runtime,
      critter,
      currentTime,
      renderProfilerContext,
      renderProfilerSampled
    });

    return false;
  }

  critter.renderSchedulerSuppressed =
    false;

  const preset =
    resolveCritterPreset(
      critter
    );

  /*
   * Apply a due frame-set update before rotation. One-shot completion can
   * switch to a frame set with its own spriteRotationOffset, so rotation must
   * consume the post-animation frame-set state in the same render pass.
   */
  const spritesheetStartedAt =
    renderProfilerSampled
      ? readRenderProfilerTime(
          renderProfilerContext
        )
      : 0;

  if (
    isCritterAliveForSimulation(
      critter
    )
  ) {
    if (holdAnimationState ===
      true) {
      if (
        spritesheetRefreshState &&
        renderProfilerContext
      ) {
        recordRenderProfilerCounter(
          renderProfilerContext,
          "animationStateHeldCount"
        );
      }
    } else {
      applyCritterSpritesheetAnimation(
        runtime,
        critter,
        spritesheetRefreshState
      );
    }
  } else {
    applyFrozenDeathTexture({
      runtime,
      critter,
      preset
    });
  }

  if (renderProfilerSampled) {
    completeRenderProfilerSampledPhase({
      context:
        renderProfilerContext,
      sampled:
        renderProfilerSampled,
      phaseName:
        "spritesheet",
      startedAt:
        spritesheetStartedAt
    });
  }

  const transformStartedAt =
    renderProfilerSampled
      ? readRenderProfilerTime(
          renderProfilerContext
        )
      : 0;

  const renderX =
    renderPose?.x ??
    critter.x;

  const renderY =
    renderPose?.y ??
    critter.y;

  const renderBaseRotation =
    renderPose?.rotation ??
    critter.rotation;

  if (
    sprite.x !== renderX ||
    sprite.y !== renderY
  ) {
    setSpritePosition(
      sprite,
      renderX,
      renderY
    );

    if (renderProfilerContext) {
      recordRenderProfilerCounter(
        renderProfilerContext,
        "positionWriteCount"
      );
    }
  }

  const renderRotation =
    renderBaseRotation +
    resolveCritterSpriteRotationOffset(
      critter,
      preset
    );

  if (
    sprite.rotation !==
      renderRotation
  ) {
    sprite.rotation =
      renderRotation;

    if (renderProfilerContext) {
      recordRenderProfilerCounter(
        renderProfilerContext,
        "rotationWriteCount"
      );
    }
  }

  // These snapshots exist only to count writes, not to decide sprite state.
  const previousScaleX =
    renderProfilerContext
      ? Number(sprite?.scale?.x)
      : null;

  const previousScaleY =
    renderProfilerContext
      ? Number(sprite?.scale?.y)
      : null;

  applyCritterRenderScale(
    critter,
    currentTime
  );

  if (renderProfilerContext && (
    Number(sprite?.scale?.x) !== previousScaleX ||
    Number(sprite?.scale?.y) !== previousScaleY
  )) {
    recordRenderProfilerCounter(
      renderProfilerContext,
      "scaleWriteCount"
    );
  }

  if (renderProfilerSampled) {
    completeRenderProfilerSampledPhase({
      context:
        renderProfilerContext,
      sampled:
        renderProfilerSampled,
      phaseName:
        "transform",
      startedAt:
        transformStartedAt
    });
  }

  /*
   * Normal population creation prepares one permanent Scene/Region mask on
   * the population container. PIXI clips every child against that static
   * geometry, so ordinary frames must not query Region hierarchy or redraw a
   * Graphics mask for each critter.
   *
   * Keep the old per-critter path only as a compatibility fallback for direct
   * renderer calls and transitional containers that have not passed through
   * current population creation.
   */
  if (
    !isContainerRegionOcclusionMaskPrepared(
      sprite?.parent ??
      null
    )
  ) {
    const regionVisibilityStartedAt =
      renderProfilerSampled
        ? readRenderProfilerTime(
            renderProfilerContext
          )
        : 0;

    const previousRegionOcclusionMasked =
      renderProfilerContext && critter.regionOcclusionMasked ===
        true;

    const previousRegionOcclusionMask =
      renderProfilerContext ? critter.regionOcclusionMask ?? null : null;

    critter.visibleByRegion =
      applyCritterRegionVisibility(
        critter,
        regionVisibilityContext ??
          runtime
      );

    if (renderProfilerContext) {
      recordRenderProfilerCounter(
        renderProfilerContext,
        "regionVisibilityCallCount"
      );
    }

    if (renderProfilerContext && critter.regionOcclusionMasked === true) {
      recordRenderProfilerCounter(
        renderProfilerContext,
        "regionMaskActiveCount"
      );
    }

    if (renderProfilerContext && (
      previousRegionOcclusionMasked !== (critter.regionOcclusionMasked === true) ||
      previousRegionOcclusionMask !== (critter.regionOcclusionMask ?? null)
    )) {
      recordRenderProfilerCounter(
        renderProfilerContext,
        "regionMaskStateChangeCount"
      );
    }

    if (renderProfilerSampled) {
      completeRenderProfilerSampledPhase({
        context:
          renderProfilerContext,
        sampled:
          renderProfilerSampled,
        phaseName:
          "regionVisibility",
        startedAt:
          regionVisibilityStartedAt
      });
    }
  }

  if (
    sprite.alpha !==
      renderAlpha
  ) {
    sprite.alpha =
      renderAlpha;

    if (renderProfilerContext) {
      recordRenderProfilerCounter(
        renderProfilerContext,
        "alphaWriteCount"
      );
    }
  }

  const appearanceStartedAt =
    renderProfilerSampled
      ? readRenderProfilerTime(
          renderProfilerContext
        )
      : 0;

  applyCritterAppearanceEffects(
    critter,
    sprite
  );

  if (renderProfilerContext) {
    recordRenderProfilerCounter(
      renderProfilerContext,
      "appearanceCallCount"
    );
  }

  if (renderProfilerSampled) {
    completeRenderProfilerSampledPhase({
      context:
        renderProfilerContext,
      sampled:
        renderProfilerSampled,
      phaseName:
        "appearance",
      startedAt:
        appearanceStartedAt
    });
  }

  const stateWritesStartedAt =
    renderProfilerSampled
      ? readRenderProfilerTime(
          renderProfilerContext
        )
      : 0;

  const spriteVisible =
    critter.viewportVisible ===
      true &&
    critter.sceneRenderVisible !==
      false &&
    critter.renderLodVisible !==
      false &&
    critter.visibleByLevel !==
      false &&
    critter.visibleByVision !==
      false;

  if (
    sprite.visible !==
      spriteVisible
  ) {
    sprite.visible =
      spriteVisible;

    if (renderProfilerContext) {
      recordRenderProfilerCounter(
        renderProfilerContext,
        "visibilityWriteCount"
      );
    }
  }

  if (
    applyCritterSpriteElevation(
      sprite,
      critter
    )
  ) {
    if (renderProfilerContext) {
      recordRenderProfilerCounter(
        renderProfilerContext,
        "elevationWriteCount"
      );
    }
  }

  if (renderProfilerSampled) {
    completeRenderProfilerSampledPhase({
      context:
        renderProfilerContext,
      sampled:
        renderProfilerSampled,
      phaseName:
        "stateWrites",
      startedAt:
        stateWritesStartedAt
    });
  }

  const depthStartedAt =
    renderProfilerSampled
      ? readRenderProfilerTime(
          renderProfilerContext
        )
      : 0;

  const depthChanged =
    applyCritterSpriteDepth(
      sprite,
      critter,
      runtime,
      depthContext
    );

  if (renderProfilerContext) {
    recordRenderProfilerCounter(
      renderProfilerContext,
      "depthEvaluationCount"
    );
  }

  if (depthChanged) {
    if (renderProfilerContext) {
      recordRenderProfilerCounter(
        renderProfilerContext,
        "depthChangeCount"
      );
    }
  }

  if (renderProfilerSampled) {
    completeRenderProfilerSampledPhase({
      context:
        renderProfilerContext,
      sampled:
        renderProfilerSampled,
      phaseName:
        "depth",
      startedAt:
        depthStartedAt
    });
  }

  const speciesEffectsStartedAt =
    renderProfilerSampled
      ? readRenderProfilerTime(
          renderProfilerContext
        )
      : 0;

  if (
    renderProfilerContext &&
    typeof critter?.critterType?.applySpriteEffects ===
      "function"
  ) {
    recordRenderProfilerCounter(
      renderProfilerContext,
      "speciesEffectCallCount"
    );
  }

  applyCritterTypeSpriteEffects({
    critter,
    sprite,
    renderContext:
      runtime,
    renderAlpha,
    currentTime
  });

  if (renderProfilerSampled) {
    completeRenderProfilerSampledPhase({
      context:
        renderProfilerContext,
      sampled:
        renderProfilerSampled,
      phaseName:
        "speciesEffects",
      startedAt:
        speciesEffectsStartedAt
    });
  }

  return true;
}


/**
 * Hide body and type-owned visual artifacts once while scheduler-hidden.
 *
 * Repeated offscreen/LOD frames do not need to re-run species visual effects.
 * The next normal render application clears the suppression flag and refreshes
 * the effect from current state.
 *
 * @param {object} options - Suppression values.
 */
function suppressCritterRenderArtifacts({
  runtime,
  critter,
  currentTime,
  renderProfilerContext = null,
  renderProfilerSampled = false
}) {
  const profiling =
    renderProfilerContext !==
      null;

  const suppressionStartedAt =
    profiling &&
    renderProfilerSampled
      ? readRenderProfilerTime(
          renderProfilerContext
        )
      : 0;

  const sprite =
    critter?.sprite;

  const visibilityWillChange =
    profiling &&
    Boolean(
      sprite &&
      sprite.visible !==
        false
    );

  const firstApplication =
    profiling &&
    critter?.renderSchedulerSuppressed !==
      true;

  if (
    sprite &&
    sprite.visible !==
      false
  ) {
    sprite.visible =
      false;
  }

  if (
    critter?.renderSchedulerSuppressed !==
      true
  ) {
    applyCritterTypeSpriteEffects({
      critter,
      sprite,
      renderContext:
        runtime,
      renderAlpha:
        0,
      currentTime
    });

    critter.renderSchedulerSuppressed =
      true;
  }

  if (!profiling) {
    return;
  }

  recordRenderProfilerCounter(
    renderProfilerContext,
    "suppressionCallCount"
  );

  if (firstApplication) {
    recordRenderProfilerCounter(
      renderProfilerContext,
      "suppressionFirstApplicationCount"
    );
  }

  if (visibilityWillChange) {
    recordRenderProfilerCounter(
      renderProfilerContext,
      "suppressionVisibilityWriteCount"
    );
  }

  if (renderProfilerSampled) {
    completeRenderProfilerSampledPhase({
      context:
        renderProfilerContext,
      sampled:
        true,
      phaseName:
        "suppression",
      startedAt:
        suppressionStartedAt
    });
  }
}

/**
 * Resolve the current vision mode once for a complete render pass.
 *
 * Uncontrolled GMs and clients with Scene token vision disabled see all
 * otherwise-renderable critters. This render-only decision does not grant
 * players the GM overview population cap. The renderer clears
 * cached constrained-vision results only when the client enters or leaves this
 * unrestricted mode, avoiding per-frame cache churn while preventing stale
 * token-POV results after selection changes.
 *
 * @param {object|null} runtime - Ambient Critters runtime.
 * @returns {Readonly<{unrestricted:boolean, visionRevision:number}>} Render-pass vision facts.
 */
function createVisionVisibilityRenderContext(
  runtime
) {
  const unrestricted =
    isCanvasVisionUnrestrictedForCurrentUser() ||
    resolveSceneTokenVisionEnabled(globalThis.canvas?.scene) === false;

  if (
    runtime &&
    typeof runtime ===
      "object"
  ) {
    const previousUnrestricted =
      visionVisibilityModeByRuntime.get(
        runtime
      );

    if (
      typeof previousUnrestricted ===
        "boolean" &&
      previousUnrestricted !==
        unrestricted &&
      Array.isArray(
        runtime.critters
      )
    ) {
      for (
        const critter of
        runtime.critters
      ) {
        if (
          critter &&
          typeof critter ===
            "object"
        ) {
          visionVisibilityStateByCritter.delete(
            critter
          );
        }
      }
    }

    visionVisibilityModeByRuntime.set(
      runtime,
      unrestricted
    );
  }

  return Object.freeze({
    unrestricted,
    visionRevision: getVisionRefreshRevision()
  });
}

/**
 * Resolve one critter's vision visibility using the render-pass mode.
 *
 * @param {object} options - Visibility values.
 * @returns {boolean} True when visible to the current user.
 */
function resolveRenderPassVisionVisibility({
  runtime,
  critter,
  currentTime,
  renderPose = null,
  visionVisibilityContext,
  renderProfilerContext = null
}) {
  const unrestricted =
    typeof visionVisibilityContext?.unrestricted ===
      "boolean"
      ? visionVisibilityContext.unrestricted
      : createVisionVisibilityRenderContext(runtime).unrestricted;

  if (unrestricted) {
    if (renderProfilerContext) {
      recordRenderProfilerCounter(
        renderProfilerContext,
        "visionUnrestrictedFastPathCount"
      );
    }

    return true;
  }

  return resolveCritterVisibleByVision({
    runtime,
    critter,
    currentTime,
    renderPose,
    visionRevision: visionVisibilityContext?.visionRevision ?? getVisionRefreshRevision(),
    renderProfilerContext
  });
}

/**
 * Resolve whether one critter should be drawn for the current user's vision.
 *
 * GM users are allowed by foundryCompatibility.js. Non-GM users receive a
 * whole-sprite culling decision based on the critter's anchor point. The test
 * runs only after viewport and level checks so hidden/offscreen critters do not
 * spend time querying Foundry vision.
 *
 * @param {object} options - Visibility values.
 * @param {object|null} options.runtime - Ambient Critters runtime.
 * @param {object|null} options.critter - Mutable critter state.
 * @returns {boolean} True when visible to the current user.
 */
function resolveCritterVisibleByVision({
  runtime,
  critter,
  currentTime,
  renderPose = null,
  visionRevision,
  renderProfilerContext = null
}) {
  void runtime;

  if (
    critter?.viewportVisible !==
      true ||
    critter?.sceneRenderVisible ===
      false ||
    critter?.visibleByLevel ===
      false
  ) {
    return true;
  }

  const now =
    normaliseRenderTimestamp(
      currentTime
    );

  const x =
    resolveFiniteNumber(
      renderPose?.x ?? critter?.x,
      0
    );

  const y =
    resolveFiniteNumber(
      renderPose?.y ?? critter?.y,
      0
    );

  const elevation = resolveCritterRenderElevation(critter);
  const viewedLevel = globalThis.canvas?.level ?? null;

  let previousState =
    visionVisibilityStateByCritter.get(
      critter
    ) ??
    null;

  if (
    !previousState &&
    critter?.visibleByVision === false &&
    // Sprite attachment tested the simulation anchor, not an interpolated one.
    (!renderPose || (x === critter.x && y === critter.y)) &&
    hasCurrentInitialCritterVision(critter)
  ) {
    previousState =
      Object.freeze({
        x,
        y,
        elevation,
        viewedLevel,
        visionRevision,
        checkedAt:
          now,
        nextCheckAt:
          resolveInitialVisionVisibilityCheckAt(
            critter,
            now
          ),
        visible:
          critter.visibleByVision
      });

    visionVisibilityStateByCritter.set(
      critter,
      previousState
    );
  }

  if (
    previousState &&
    shouldReuseVisionVisibilityState({
      previousState,
      x,
      y,
      elevation,
      viewedLevel,
      visionRevision,
      currentTime:
        now
    })
  ) {
    if (renderProfilerContext) {
      recordRenderProfilerCounter(
        renderProfilerContext,
        "visionCacheHitCount"
      );
    }

    return previousState.visible;
  }

  if (renderProfilerContext) {
    recordRenderProfilerCounter(
      renderProfilerContext,
      "visionGeometryCheckCount"
    );
  }

  try {
    const visible =
      isCanvasPointVisibleToCurrentUser({
        x,
        y,
        elevation,
        viewedLevel,
        tolerance:
          0
      });

    visionVisibilityStateByCritter.set(
      critter,
      Object.freeze({
        x,
        y,
        elevation,
        viewedLevel,
        visionRevision,
        checkedAt:
          now,
        nextCheckAt:
          resolveNextVisionVisibilityCheckAt({
            previousState,
            currentTime:
              now
          }),
        visible
      })
    );

    return visible;
  } catch (error) {
    reportDiagnostic({
      code:
        "rendering.visibility.vision-resolution-failed",
      severity:
        "warn",
      message:
        "Critter vision visibility could not be resolved; keeping critter visible.",
      context: {
        critterId:
          critter?.id ?? null,
        x,
        y
      },
      nextAction:
        "Check the canvas visibility API; critters remain visible when vision checks fail.",
      error
    });

    visionVisibilityStateByCritter.set(
      critter,
      Object.freeze({
        x,
        y,
        elevation,
        viewedLevel,
        visionRevision,
        checkedAt:
          now,
        nextCheckAt:
          resolveNextVisionVisibilityCheckAt({
            previousState,
            currentTime:
              now
          }),
        visible:
          true
      })
    );

    return true;
  }
}

/**
 * Determine whether a recent vision result remains suitable for this frame.
 *
 * @param {object} options - Cache comparison values.
 * @returns {boolean} True when the cached result can be reused.
 */
function shouldReuseVisionVisibilityState({
  previousState,
  x,
  y,
  elevation,
  viewedLevel,
  visionRevision,
  currentTime
}) {
  // Foundry has refreshed sight since this result was checked. Both positive
  // and negative results must follow the new observer/lighting/wall geometry.
  if (previousState.visionRevision !== visionRevision) return false;
  if (previousState.elevation !== elevation || previousState.viewedLevel !== viewedLevel) return false;
  // A visible critter can cross a sight boundary after moving even a fraction
  // of a pixel. Recheck before drawing its new position; the slower cadence
  // and distance threshold remain appropriate for discovering hidden critters.
  if (previousState.visible && (previousState.x !== x || previousState.y !== y)) return false;
  const elapsedMS =
    Math.max(
      0,
      currentTime -
      previousState.checkedAt
    );

  const nextCheckAt =
    Number(
      previousState?.nextCheckAt
    );

  if (
    Number.isFinite(
      nextCheckAt
    )
  ) {
    if (
      currentTime >=
        nextCheckAt
    ) {
      return false;
    }

    if (
      elapsedMS <
        VISION_MOVEMENT_RECHECK_MINIMUM_INTERVAL_MS
    ) {
      return true;
    }
  } else if (
    elapsedMS >=
      VISION_VISIBILITY_CHECK_INTERVAL_MS
  ) {
    return false;
  }

  const deltaX =
    x -
    previousState.x;

  const deltaY =
    y -
    previousState.y;

  return deltaX *
    deltaX +
    deltaY *
    deltaY <
    VISION_MOVEMENT_RECHECK_DISTANCE_SQUARED;
}


/**
 * Stagger the first recurring visibility refresh across the cache interval.
 * Initial hidden results can be reused to avoid one population-wide burst.
 * Visible critters establish a fresh result in the animation loop because they
 * may already have moved since the sprite's initial visibility check.
 *
 * @param {object|null} critter - Mutable critter state.
 * @param {number} currentTime - Current render timestamp.
 * @returns {number} Next full visibility-check timestamp.
 */
function resolveInitialVisionVisibilityCheckAt(
  critter,
  currentTime
) {
  const phase =
    resolveDeterministicVisionCheckPhase(
      critter?.id ??
      critter?.index ??
      "critter"
    );

  return currentTime +
    VISION_VISIBILITY_CHECK_INTERVAL_MS *
      (
        0.5 +
        phase
      );
}

/**
 * Advance one critter's recurring check schedule without synchronising all
 * critters to the current frame.
 *
 * @param {object} options - Scheduling values.
 * @returns {number} Next full visibility-check timestamp.
 */
function resolveNextVisionVisibilityCheckAt({
  previousState,
  currentTime
}) {
  const previousNextCheckAt =
    Number(
      previousState?.nextCheckAt
    );

  if (
    Number.isFinite(
      previousNextCheckAt
    )
  ) {
    let nextCheckAt =
      previousNextCheckAt;

    while (
      nextCheckAt <=
        currentTime
    ) {
      nextCheckAt +=
        VISION_VISIBILITY_CHECK_INTERVAL_MS;
    }

    return nextCheckAt;
  }

  return currentTime +
    VISION_VISIBILITY_CHECK_INTERVAL_MS;
}

/** @returns {number} Deterministic unit value in the range [0, 1). */
function resolveDeterministicVisionCheckPhase(
  value
) {
  const text =
    String(
      value ??
      ""
    );

  let hash =
    2166136261;

  for (
    let index = 0;
    index < text.length;
    index += 1
  ) {
    hash ^=
      text.charCodeAt(
        index
      );

    hash =
      Math.imul(
        hash,
        16777619
      );
  }

  hash ^=
    hash >>>
    16;

  hash =
    Math.imul(
      hash,
      0x7feb352d
    );

  hash ^=
    hash >>>
    15;

  hash =
    Math.imul(
      hash,
      0x846ca68b
    );

  hash ^=
    hash >>>
    16;

  return (
    hash >>>
    0
  ) /
    4294967296;
}

/** @returns {number} Safe render timestamp. */
function normaliseRenderTimestamp(
  value
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  )
    ? numericValue
    : Date.now();
}

/**
 * Apply a finite point elevation to the critter sprite.
 *
 * The population container is also stamped during creation, but applying the
 * value here protects respawns and any Foundry/Levels sorting pass that reads
 * from the child display object. Missing metadata resolves to Base elevation 0.
 *
 * @param {object|null} sprite - PIXI display object.
 * @param {object|null} critter - Runtime critter state.
 */
function applyCritterSpriteElevation(
  sprite,
  critter
) {
  if (
    !sprite ||
    typeof sprite !== "object"
  ) {
    return false;
  }

  const resolvedElevation = resolveCritterRenderElevation(critter);

  const cachedElevation =
    spriteElevationStateByReference.get(
      sprite
    );

  if (
    cachedElevation ===
      resolvedElevation &&
    sprite.elevation ===
      resolvedElevation
  ) {
    return false;
  }

  sprite.elevation =
    resolvedElevation;

  spriteElevationStateByReference.set(
    sprite,
    resolvedElevation
  );

  return true;
}


/**
 * Resolve whether one critter is render-visible from the active viewed
 * elevation.
 *
 * Visibility is deliberately looser than physical interaction. A token at
 * elevation 10 should not squash or frighten critters at elevation 0, but the
 * viewer may still see those lower critters through transparent/overhead
 * Levels tiles or transparent native backgrounds. Native v14 resolves floor
 * boundaries, allowing lower elevations while rejecting unlinked higher floors.
 * Interaction uses
 * the stricter token-vs-critter range checks in levelAwareness.js.
 *
 * Hidden-by-level critters remain alive but use the population background
 * simulation cadence. This helper controls PIXI visibility and remains the
 * fallback for direct render calls outside the normal population scheduler.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {object} critter - Mutable critter state.
 * @returns {boolean} True when visible from the active viewed elevation.
 */
function resolveCritterVisibleByLevel(
  runtime,
  critter
) {
  const activeElevationBand =
    runtime?.frame?.activeElevationBand ??
    runtime?.levelAwareness?.activeElevationBand ??
    runtime?.levelAwareness?.elevationBand ??
    null;

  if (!activeElevationBand) {
    return true;
  }

  try {
    const provider =
      resolveRuntimeLevelProvider(
        runtime,
        critter
      );

    return createPopulationLevelVisibilitySnapshot({
      populationLevel:
        critter?.populationLevel ??
        critter?.level ??
        {
          provider,
          levelProvider:
            provider,
          elevationBand:
            critter?.elevationBand
        },
      activeElevationBand
    }).visibleByLevel;
  } catch (error) {
    reportDiagnostic({
      code:
        "rendering.visibility.level-resolution-failed",
      severity:
        "warn",
      message:
        "Critter level visibility could not be resolved; keeping critter visible.",
      context: {
        critterId:
          critter?.id ?? null,
        provider:
          runtime?.levelAwareness?.provider ??
          runtime?.levelAwareness?.providerMode ??
          null
      },
      nextAction:
        "Check level-awareness configuration; critters remain visible when level checks fail.",
      error
    });

    return true;
  }
}

/**
 * Resolve the effective level provider for render visibility.
 *
 * @param {object|null} runtime - Runtime owner.
 * @param {object|null} critter - Runtime critter state.
 * @returns {string} Provider identifier.
 */
function resolveRuntimeLevelProvider(
  runtime,
  critter
) {
  return normaliseProviderIdentifier(
    critter?.levelProvider ??
    critter?.provider ??
    critter?.populationLevel?.provider ??
    critter?.populationLevel?.levelProvider ??
    runtime?.frame?.populationLevel?.provider ??
    runtime?.frame?.populationLevel?.levelProvider ??
    runtime?.levelAwareness?.provider ??
    runtime?.levelAwareness?.levelProvider ??
    runtime?.levelAwareness?.populationLevel?.provider ??
    runtime?.levelAwareness?.populationLevel?.levelProvider,
    "base"
  );
}

/**
 * @param {unknown} value - Candidate provider identifier.
 * @param {string} fallback - Fallback identifier.
 * @returns {string} Normalised provider identifier.
 */
function normaliseProviderIdentifier(
  value,
  fallback
) {
  if (
    typeof value === "string"
  ) {
    const trimmed =
      value.trim();

    if (
      trimmed.length >
        0
    ) {
      return trimmed;
    }
  }

  return fallback;
}

/**
 * Apply the critter's base scale and any active confirmed-hit reaction.
 *
 * A CritterType opts in by assigning a positive hitReactionDurationMs. Damage
 * greater than zero briefly compresses the sprite. Zero-damage immune
 * interactions briefly enlarge it. The pulse returns smoothly to the base
 * scale and never mutates critter.scale.
 *
 * @param {object} critter - Mutable local critter state.
 * @param {number} currentTime - Current timestamp.
 */
function applyCritterRenderScale(
  critter,
  currentTime
) {
  const sprite =
    critter.sprite;

  if (
    !sprite ||
    sprite.destroyed
  ) {
    return;
  }

  const baseScale =
    resolveFiniteNumber(
      critter.scale,
      1
    );

  const reactionMultiplier =
    resolveConfirmedHitScaleMultiplier(
      critter,
      currentTime
    );

  setUniformSpriteScale(
    sprite,
    baseScale *
      reactionMultiplier
  );
}

/**
 * Apply uniform scale without assuming a particular PIXI generation.
 *
 * @param {object} sprite - PIXI display object.
 * @param {number} scale - Positive scale value.
 */
function setUniformSpriteScale(
  sprite,
  scale
) {
  const validScale =
    Number.isFinite(
      scale
    ) &&
    scale >
      0
      ? scale
      : 1;

  setSpriteScale(
    sprite,
    validScale
  );
}

/**
 * Return the final sprite alpha for the current lifecycle.
 *
 * @param {object} critter - Mutable local critter state.
 * @returns {number} Alpha between zero and one.
 */
function resolveCritterRenderAlpha(
  critter,
  currentTime
) {
  if (isCritterRenderSuppressed(critter)) {
    return 0;
  }

  if (isCritterAliveForSimulation(critter)) {
    return clamp(
      resolveLivingCritterRenderAlpha(
        critter
      ) *
        getClientDensityAlpha(critter) *
        resolveCritterTimeSensitivityAlphaMultiplier(
          critter
        ) *
        resolveCritterOpacityMultiplier(
          critter
        ) *
        resolveCritterInitialRevealMultiplier(
          critter,
          currentTime
        ) *
        resolveCritterRenderLodAlphaMultiplier(
          critter,
          currentTime
        ),
      0,
      1,
      0
    );
  }

  const deathStartAlpha =
    hasFiniteStoredNumber(
      critter.deathStartAlpha
    )
      ? Number(
          critter.deathStartAlpha
        )
      : resolveBaseCritterAlpha(critter);

  const fadeAlpha = clamp(
    critter.deathFadeAlpha,
    0,
    1,
    0
  );

  return clamp(
    deathStartAlpha *
      fadeAlpha *
      resolveCritterOpacityMultiplier(
        critter
      ),
    0,
    1,
    0
  );
}

/**
 * Resolve the short fade-in used when LOD promotes a replacement critter.
 *
 * Sticky selection prevents routine churn. This multiplier smooths the rare
 * cases where a selected critter leaves the extended viewport and a new one
 * must be promoted inside the visible area.
 *
 * @param {object|null} critter - Mutable local critter state.
 * @param {number} currentTime - Current render timestamp.
 * @returns {number} Multiplier from zero to one.
 */
function resolveCritterRenderLodAlphaMultiplier(
  critter,
  currentTime
) {
  const startedAt =
    Number(
      critter?.renderLodRevealStartedAt
    );

  const durationMs =
    Number(
      critter?.renderLodRevealDurationMs
    );

  if (
    !Number.isFinite(
      startedAt
    ) ||
    !Number.isFinite(
      durationMs
    ) ||
    durationMs <= 0
  ) {
    return 1;
  }

  const elapsedMs =
    Number(
      currentTime
    ) -
    startedAt;

  if (
    !Number.isFinite(
      elapsedMs
    ) ||
    elapsedMs >=
      durationMs
  ) {
    return 1;
  }

  return clamp(
    elapsedMs /
      durationMs,
    0,
    1,
    1
  );
}

/**
 * Resolve one living critter's current render opacity.
 *
 * Species render fades are living local behaviours, not death lifecycle states.
 * Their fade is stored on critter.alpha by species visual code.
 * The animation renderer must therefore prefer the current state alpha for
 * living critters.
 *
 * @param {object} critter - Mutable local critter state.
 * @returns {number} Alpha between zero and one.
 */
function resolveLivingCritterRenderAlpha(
  critter
) {
  const currentAlpha = Number(critter.alpha);
  if (Number.isFinite(currentAlpha)) {
    return Math.min(1, Math.max(0, currentAlpha));
  }

  const candidates = [
    critter.renderAlpha,
    critter.visualAlpha,
    critter.sprite?.alpha
  ];

  for (const candidate of candidates) {
    const numericValue = Number(candidate);

    if (Number.isFinite(numericValue)) {
      return clamp(numericValue, 0, 1, 1);
    }
  }

  return resolveBaseCritterAlpha(critter);
}

/**
 * Resolve the render-only activity fade multiplier.
 *
 * @param {object|null} critter - Mutable local critter state.
 * @returns {number} Multiplier from 0 to 1.
 */
function resolveCritterTimeSensitivityAlphaMultiplier(
  critter
) {
  const multiplier =
    Number(
      critter?.timeSensitivityAlphaMultiplier
    );

  if (
    !Number.isFinite(
      multiplier
    )
  ) {
    return 1;
  }

  return clamp(
    multiplier,
    0,
    1,
    1
  );
}

function isCritterRenderSuppressed(
  critter
) {
  return Boolean(
    critter?.hidden === true ||
    critter?.visible === false ||
    critter?.renderable === false
  );
}

function resolveCritterSpriteRotationOffset(
  critter,
  preset
) {
  const frameSet =
    resolveCritterActiveFrameSet(
      critter,
      preset
    );

  return (
    resolveFiniteNumber(
      preset?.spriteRotationOffset,
      0
    ) +
    resolveFiniteNumber(
      frameSet?.spriteRotationOffset,
      0
    )
  );
}

function resolveCritterActiveFrameSet(
  critter,
  preset
) {
  const frameSets =
    preset?.animation?.frameSets;

  if (
    !frameSets ||
    typeof frameSets !==
      "object"
  ) {
    return null;
  }

  const frameSetId =
    typeof critter?.activeFrameSetId ===
      "string"
      ? critter.activeFrameSetId
      : (
          typeof preset?.animation?.defaultFrameSetId ===
            "string"
            ? preset.animation.defaultFrameSetId
            : null
        );

  return frameSetId
    ? frameSets[frameSetId] ?? null
    : null;
}
