// Purpose: Adapt movement and profiling context and stagger web behavior updates.

import {
  createStandardMovementContext,
  resolveStandardMovementWallSegments
} from "../../../simulation/movement/MovementResolver.js";

import {
  clamp,
  normaliseOptionalIdentifier,
  resolveNonNegativeNumber,
  resolvePositiveNumber,
  resolveFiniteNumber
} from "./spiderBehaviourValues.js";

export function resolveSpiderSpeciesProfiler(
  context
) {
  const profiler =
    context?.speciesProfiler;

  return (
    profiler &&
    typeof profiler.now ===
      "function" &&
    typeof profiler.record ===
      "function"
  )
    ? profiler
    : null;
}

export function beginSpiderSpeciesPhase(
  profiler
) {
  return profiler
    ? profiler.now()
    : null;
}

export function endSpiderSpeciesPhase({
  profiler,
  phaseName,
  startedAt
}) {
  if (
    !profiler ||
    startedAt ===
      null
  ) {
    return;
  }

  const endedAt =
    profiler.now();

  profiler.record(
    phaseName,
    Math.max(
      0,
      endedAt -
      startedAt
    )
  );
}

export function createSpiderMovementContext({
  context,
  sceneRect,
  deltaMS,
  wallSegments,
  localNavigationMode
}) {
  const environment =
    resolveSpiderRegionEnvironment(
      context
    );

  const regionRestrictionService =
    resolveSpiderRegionRestrictionService(
      context
    );

  const regionRestrictionDiagnostics =
    environment?.getRegionRestrictionDiagnostics?.() ??
    environment?.regionRestrictionDiagnostics ??
    regionRestrictionService?.getDiagnostics?.() ??
    regionRestrictionService?.regionRestrictionDiagnostics ??
    null;

  return createStandardMovementContext({
    context,
    sceneRect,
    deltaMS,
    environment,
    regionRestrictionIndex:
      environment?.getRegionRestrictionIndex?.() ??
      environment?.regionRestrictionIndex ??
      regionRestrictionService?.getRegionRestrictionIndex?.() ??
      regionRestrictionService?.regionRestrictionIndex ??
      context.regionRestrictionIndex ??
      context.frame?.regionRestrictionIndex ??
      context.population?.regionRestrictionIndex ??
      context.runtime?.regionRestrictionIndex ??
      null,
    regionRestrictionDiagnostics,
    regionRestrictionActive:
      environment?.isRegionRestrictionActive?.() ===
        true ||
      regionRestrictionDiagnostics?.active ===
        true ||
      context.regionRestrictionActive ===
        true,
    wallSegments,
    localNavigationMode
  });
}

export function resolveMovementWallSegments(
  context
) {
  return resolveStandardMovementWallSegments(
    context
  );
}

function resolveSpiderRegionEnvironment(
  context
) {
  return firstPlainObjectCandidate(
    context?.environment,
    context?.frame?.environment,
    context?.population?.environment,
    context?.frame?.population?.environment,
    context?.services?.regionRestrictions?.environment,
    context?.population?.services?.regionRestrictions?.environment,
    context?.frame?.services?.regionRestrictions?.environment,
    context?.runtime?.services?.regionRestrictions?.environment
  );
}

function resolveSpiderRegionRestrictionService(
  context
) {
  return firstPlainObjectCandidate(
    context?.services?.regionRestrictions,
    context?.population?.services?.regionRestrictions,
    context?.frame?.services?.regionRestrictions,
    context?.runtime?.services?.regionRestrictions
  );
}

function firstPlainObjectCandidate(
  ...candidates
) {
  for (const candidate of candidates) {
    if (
      candidate &&
      typeof candidate ===
        "object" &&
      !Array.isArray(
        candidate
      )
    ) {
      return candidate;
    }
  }

  return null;
}

export function resolveCurrentTime(
  context
) {
  const candidate =
    Number(
      context.currentTime ??
      context.frame?.currentTime
    );

  return Number.isFinite(
    candidate
  )
    ? candidate
    : Date.now();
}

export function resolveSpiderWebBehaviourUpdatePhase(
  critter
) {
  const configuredPhase =
    Number(
      critter?.spiderWebBehaviourUpdatePhase
    );

  if (
    Number.isFinite(
      configuredPhase
    )
  ) {
    return clamp(
      configuredPhase,
      0,
      0.999999999
    );
  }

  const identity =
    [
      normaliseOptionalIdentifier(
        critter?.id
      ) ??
        "spider",
      resolveNonNegativeNumber(
        critter?.lifecycle,
        0
      )
    ].join(
      ":"
    );

  let hash =
    2166136261;

  for (
    let index =
      0;
    index <
      identity.length;
    index +=
      1
  ) {
    hash ^=
      identity.charCodeAt(
        index
      );

    hash =
      Math.imul(
        hash,
        16777619
      );
  }

  return (
    hash >>>
    0
  ) /
    4294967296;
}

export function shouldUpdateSpiderWebBehaviour({
  critter,
  preset,
  currentTime
}) {
  if (
    preset?.preferWebs !==
      true
  ) {
    critter.spiderWebBehaviourNextUpdateAt =
      0;

    return false;
  }

  const intervalMs =
    resolvePositiveNumber(
      preset.webBehaviourUpdateIntervalMs,
      1_000
    );

  const now =
    resolveFiniteNumber(
      currentTime,
      Date.now()
    );

  const nextUpdateAt =
    resolveNonNegativeNumber(
      critter.spiderWebBehaviourNextUpdateAt,
      0
    );

  if (
    nextUpdateAt >
      now
  ) {
    return false;
  }

  const phase =
    clamp(
      resolveFiniteNumber(
        critter.spiderWebBehaviourUpdatePhase,
        0
      ),
      0,
      0.999999999
    );

  const cycleStart =
    Math.floor(
      now /
      intervalMs
    ) *
    intervalMs;

  let followingUpdateAt =
    cycleStart +
    phase *
      intervalMs;

  if (
    followingUpdateAt <=
      now
  ) {
    followingUpdateAt +=
      intervalMs;
  }

  critter.spiderWebBehaviourNextUpdateAt =
    followingUpdateAt;

  return true;
}

export function isUsableSpider(
  critter
) {
  return Boolean(
    critter &&
    typeof critter ===
      "object" &&
    Number.isFinite(
      critter.x
    ) &&
    Number.isFinite(
      critter.y
    ) &&
    Number.isFinite(
      critter.rotation
    ) &&
    typeof critter.random ===
      "function"
  );
}
