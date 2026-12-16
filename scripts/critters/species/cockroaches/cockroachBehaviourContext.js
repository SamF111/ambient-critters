// scripts/critters/species/cockroaches/cockroachBehaviourContext.js

/**
 * Purpose
 *
 * This module owns adaptation from the generic runtime, population,
 * environment, service, and frame update context into the narrower cockroach
 * behaviour context. It exists so cockroachBehaviour.js can focus on the
 * species state machine and cockroachShared.js can remain a library of
 * cockroach-local data and geometry helpers.
 */

import {
  firstObjectCandidate as firstObject,
  resolvePopulationEnvironmentReference,
  resolvePopulationServicesReference
} from "../../../runtime/runtimeReferences.js";

import {
  resolveAmbientCrittersFrame
} from "../../../runtime/frame/AmbientCrittersFrame.js";

import {
  normaliseCurrentTime,
  normaliseDeltaMS,
  normaliseTokenMovementContext,
  resolveMovementConfiguration,
  resolvePreset,
  resolveSceneRectangle,
  resolveVisionWallSegments,
  resolveWallSegments
} from "./cockroachUtilities.js";

/**
 * Normalise the structured behaviour context used by cockroaches.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} context - Candidate behaviour context.
 * @returns {Readonly<object>} Normalised update context.
 */
export function normaliseCockroachBehaviourContext(
  critter,
  context
) {
  const safeContext =
    context &&
    typeof context ===
      "object"
      ? context
      : {};

  const frame =
    resolveAmbientCrittersFrame(
      safeContext
    );

  const runtime =
    firstObject(
      safeContext.runtime,
      frame?.runtime
    );

  const population =
    firstObject(
      safeContext.population,
      frame?.population
    );

  const environment =
    resolvePopulationEnvironmentReference(
      safeContext,
      frame,
      population,
      {
        environment:
          runtime?.environment
      }
    );

  const services =
    resolvePopulationServicesReference(
      safeContext,
      frame,
      population,
      {
        services:
          runtime?.services
      }
    );

  const wallResolutionContext =
    {
      ...safeContext,

      environment,
      sceneRect:
        frame?.sceneRect ??
        safeContext.sceneRect
    };

  const preset =
    resolvePreset(
      critter,
      safeContext
    );

  const sceneRect =
    resolveSceneRectangle(
      wallResolutionContext
    );

  const deltaMS =
    normaliseDeltaMS(
      frame?.deltaMS ??
      safeContext.deltaMS
    );

  return Object.freeze({
    runtime:
      runtime,

    population,
    environment,
    services,
    frame,

    preset,

    movementConfiguration:
      resolveMovementConfiguration(
        preset,
        safeContext
      ),

    sceneRect,

    deltaMS,
    deltaSeconds:
      frame?.deltaSeconds ??
      deltaMS / 1000,

    wallSegments:
      resolveWallSegments(
        wallResolutionContext
      ),

    visionWallSegments:
      resolveVisionWallSegments(
        wallResolutionContext
      ),

    threatOcclusionWallSegments:
      resolveVisionWallSegments(
        wallResolutionContext
      ),

    wallPolicy:
      safeContext.wallPolicy ??
      environment?.wallPolicy ??
      null,

    wallGeometryRevision:
      safeContext.wallGeometryRevision ??
      environment?.wallGeometryRevision ??
      null,

    tokenMovementContext:
      normaliseTokenMovementContext(
        frame?.tokenMovementContext ??
        safeContext.tokenMovementContext
      ),

    trailEcology:
      safeContext.trailEcology ??
      null,

    lightSources:
      Array.isArray(
        frame?.lightSources
      )
        ? frame.lightSources
        : resolveLightSources(
            safeContext,
            frame,
            environment,
            population,
            runtime
          ),

    frames:
      Array.isArray(
        frame?.frames
      )
        ? frame.frames
        : Array.isArray(
            safeContext.frames
          )
        ? safeContext.frames
        : null,

    currentTime:
      frame?.currentTime ??
      normaliseCurrentTime(
        safeContext.currentTime
      ),

    sharedPopulationState:
      safeContext.sharedPopulationState ??
      population?.sharedState ??
      null
  });
}

function resolveLightSources(
  context,
  frame,
  environment,
  population,
  runtime
) {
  const lights =
    [];

  const seenCollections =
    new Set();

  const candidates = [
    context.lightSources,
    context.lights,
    frame?.lightSources,
    frame?.lights,
    environment?.lightSources,
    environment?.lights,
    typeof environment?.getLightSources ===
      "function"
      ? environment.getLightSources()
      : null,
    population?.lightSources,
    population?.lights,
    population?.environment?.lightSources,
    typeof population?.environment?.getLightSources ===
      "function"
      ? population.environment.getLightSources()
      : null,
    runtime?.lightSources,
    runtime?.lights,
    runtime?.lighting?.sources,
    runtime?.canvas?.effects?.lightSources,
    runtime?.canvas?.lighting?.sources,
    runtime?.canvas?.tokens?.placeables,
    runtime?.canvas?.tokens?.objects?.children,
    runtime?.canvas?.scene?.tokens,
    context.canvas?.effects?.lightSources,
    context.canvas?.lighting?.sources,
    context.canvas?.tokens?.placeables,
    context.canvas?.tokens?.objects?.children,
    context.canvas?.scene?.tokens,
    globalThis.canvas?.effects?.lightSources,
    globalThis.canvas?.lighting?.sources,
    globalThis.canvas?.lighting?.placeables,
    globalThis.canvas?.lights?.placeables,
    globalThis.canvas?.tokens?.placeables,
    globalThis.canvas?.tokens?.objects?.children,
    globalThis.canvas?.scene?.tokens,
    globalThis.canvas?.scene?.lights
  ];

  for (
    const candidate of
    candidates
  ) {
    appendLightSourceCandidates(
      lights,
      candidate,
      seenCollections
    );
  }

  return Object.freeze(
    lights
  );
}

function appendLightSourceCandidates(
  output,
  value,
  seenCollections
) {
  if (!value) {
    return;
  }

  if (
    typeof value ===
      "object"
  ) {
    if (
      seenCollections.has(
        value
      )
    ) {
      return;
    }

    seenCollections.add(
      value
    );
  }

  if (
    Array.isArray(
      value
    )
  ) {
    for (
      const entry of
      value
    ) {
      appendLightSourceCandidates(
        output,
        entry,
        seenCollections
      );
    }

    return;
  }

  if (
    value instanceof Map ||
    value instanceof Set
  ) {
    for (
      const entry of
      value.values()
    ) {
      appendLightSourceCandidates(
        output,
        entry,
        seenCollections
      );
    }

    return;
  }

  output.push(
    value
  );
}
