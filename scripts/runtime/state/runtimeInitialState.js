// scripts/runtime/state/runtimeInitialState.js

/**
 * Purpose
 *
 * This module owns construction of the plain runtime singleton state shape.
 * runtimeRegistry.js creates and installs the AmbientCrittersRuntime singleton.
 * This factory supplies its plain initial state, keeping subsystem defaults
 * together so the runtime owner does not import every state constructor.
 */

import {
  createDebugOverlayRuntimeState
} from "../debug/debugOverlayState.js";

import {
  createTrailEcologyRuntimeState
} from "../trails/trailEcologyRuntimeState.js";

import {
  createWallGeometryRuntimeState
} from "../walls/wallGeometryRuntimeState.js";

import {
  createLevelAwarenessRuntimeState
} from "../levels/levelAwarenessRuntimeState.js";

import {
  createSquashingRuntimeState
} from "../squashing/squashingRuntimeState.js";

import {
  createEcologyRuntimeState
} from "../ecology/ecologyRuntimeState.js";

import {
  createPauseAndSquashingRuntimePolicy
} from "./pauseAndSquashingPolicy.js";

/**
 * Create the mutable Ambient Critters runtime state object.
 *
 * Runtime state must never store mutable Foundry documents. It stores local
 * render references, immutable snapshots, Maps, Sets, and plain subsystem
 * state objects owned by the relevant runtime modules.
 *
 * @returns {object} Mutable runtime singleton state.
 */
export function createAmbientCrittersRuntimeState() {
  const pauseAndSquashingPolicy =
    createPauseAndSquashingRuntimePolicy();

  const gamePaused =
    globalThis.game?.paused ===
      true;

  return {
    ready:
      false,

    running:
      false,

    sceneId:
      null,

    generationId:
      0,

    activeSceneConfiguration:
      null,

    activePreset:
      null,

    requestedPopulation:
      0,

    renderedPopulation:
      0,

    populationContext:
      null,

    populationDiagnostics:
      null,

    populations:
      new Map(),

    renderLayerContainers:
      Object.create(
        null
      ),

    tickerCallback:
      null,

    textureRefreshRequested:
      false,

    critters:
      [],

    trails:
      [],

    trailEcology:
      createTrailEcologyRuntimeState(),

    trailEcologySummary:
      null,

    trailEcologySignature:
      null,

    ecology:
      createEcologyRuntimeState(),

    debugOverlay:
      createDebugOverlayRuntimeState(),

    wallGeometry:
      createWallGeometryRuntimeState(),

    levelAwareness:
      createLevelAwarenessRuntimeState(),

    pauseAndSquashingPolicy,

    gamePaused,

    pauseCrittersWhenGamePaused:
      pauseAndSquashingPolicy.pauseCrittersWhenGamePaused,

    critterAnimationPaused:
      gamePaused ===
        true &&
      pauseAndSquashingPolicy.pauseCrittersWhenGamePaused ===
        true,

    squashing:
      createSquashingRuntimeState(),

    textures:
      new Map(),

    frames:
      new Map(),

    api:
      null
  };
}
