// Purpose: Resolve bird ground terrain eligibility and build walking movement contexts.

import {
  createStandardMovementContext
} from "../../../simulation/movement/MovementResolver.js";

import {
  resolveRegionRestrictionAtPoint
} from "../../../spatial/regionRestrictionIndex.js";

const PROTECTED_LAND_TAG =
  "land";

const PROTECTED_INTERNAL_LAND_TAG =
  "_land";

const PROTECTED_WATER_TAG =
  "water";

const PROTECTED_INTERNAL_WATER_TAG =
  "_water";

export function isBirdGroundBlockedByRegionTerrain({
  critter,
  context
}) {
  const hierarchy =
    resolveBirdRegionHierarchyAtPoint({
      critter,
      context
    });

  return doesBirdRegionHierarchyBlockGround(
    hierarchy
  );
}

function isBirdGroundPointAllowedByRegionTerrain({
  context,
  x,
  y
}) {
  const hierarchy =
    resolveBirdRegionHierarchyAtPoint({
      context,
      x,
      y
    });

  return !doesBirdRegionHierarchyBlockGround(
    hierarchy
  );
}

function doesBirdRegionHierarchyBlockGround(
  hierarchy
) {
  if (!hierarchy) {
    return false;
  }

  if (
    hierarchy.conflict
  ) {
    return true;
  }

  const tags =
    Array.isArray(
      hierarchy.activeRegion?.tags
    )
      ? hierarchy.activeRegion.tags
      : [];

  const hasWaterTerrain =
    tags.includes(
      PROTECTED_WATER_TAG
    ) ||
    tags.includes(
      PROTECTED_INTERNAL_WATER_TAG
    );

  if (
    hasWaterTerrain
  ) {
    return true;
  }

  if (
    tags.includes(
      PROTECTED_LAND_TAG
    ) ||
    tags.includes(
      PROTECTED_INTERNAL_LAND_TAG
    )
  ) {
    return false;
  }

  return false;
}

function resolveBirdRegionHierarchyAtPoint({
  critter = null,
  context,
  x: explicitX = null,
  y: explicitY = null
}) {
  const x =
    Number(
      explicitX ??
      critter?.x
    );

  const y =
    Number(
      explicitY ??
      critter?.y
    );

  if (
    !Number.isFinite(
      x
    ) ||
    !Number.isFinite(
      y
    )
  ) {
    return null;
  }

  const environment =
    resolveBirdRegionEnvironment(
      context
    );

  if (
    typeof environment?.resolveRegionHierarchyAtPoint ===
      "function"
  ) {
    return environment.resolveRegionHierarchyAtPoint(
      x,
      y
    );
  }

  const regionRestrictionService =
    resolveBirdRegionRestrictionService(
      context
    );

  if (
    typeof regionRestrictionService?.resolveRegionHierarchyAtPoint ===
      "function"
  ) {
    return regionRestrictionService.resolveRegionHierarchyAtPoint(
      x,
      y
    );
  }

  const index =
    resolveBirdRegionRestrictionIndex(
      context
    );

  if (!index) {
    return null;
  }

  return resolveRegionRestrictionAtPoint(
    index,
    x,
    y
  );
}

export function createWalkingBirdMovementContext({
  context,
  sceneRect,
  deltaMS
}) {
  const environment =
    resolveBirdRegionEnvironment(
      context
    );

  const regionRestrictionIndex =
    resolveBirdRegionRestrictionIndex(
      context
    );

  const regionRestrictionService =
    resolveBirdRegionRestrictionService(
      context
    );

  const regionRestrictionDiagnostics =
    environment?.getRegionRestrictionDiagnostics?.() ??
    environment?.regionRestrictionDiagnostics ??
    regionRestrictionService?.getDiagnostics?.() ??
    null;

  return createStandardMovementContext({
    context,
    sceneRect,
    deltaMS,
    environment,
    regionRestrictionIndex,
    regionRestrictionDiagnostics,
    regionRestrictionActive:
      environment?.isRegionRestrictionActive?.() ===
        true ||
      regionRestrictionDiagnostics?.active ===
        true ||
      hasBirdRegionHierarchyResolver(
        context
      ),
    isMovementPointAllowed:
      (
        x,
        y
      ) =>
        isWalkingBirdMovementPointAllowed({
          context,
          x,
          y
        })
  });
}

export function isWalkingBirdMovementPointAllowed({
  context,
  x,
  y
}) {
  if (
    !isBirdGroundPointAllowedByRegionTerrain({
      context,
      x,
      y
    })
  ) {
    return false;
  }

  const environment =
    resolveBirdRegionEnvironment(
      context
    );

  const regionRestrictionService =
    resolveBirdRegionRestrictionService(
      context
    );

  if (
    typeof environment?.isMovementPointAllowed ===
      "function"
  ) {
    return environment.isMovementPointAllowed(
      x,
      y
    ) !==
      false;
  }

  if (
    typeof regionRestrictionService?.isMovementPointAllowed ===
      "function"
  ) {
    return regionRestrictionService.isMovementPointAllowed(
      x,
      y
    ) !==
      false;
  }

  if (
    typeof environment?.isPointAllowedByRegionRestriction ===
      "function"
  ) {
    return environment.isPointAllowedByRegionRestriction(
      x,
      y
    ) !==
      false;
  }

  const index =
    resolveBirdRegionRestrictionIndex(
      context
    );

  if (!index) {
    return true;
  }

  return resolveRegionRestrictionAtPoint(
    index,
    x,
    y
  ).allowed !==
    false;
}

function hasBirdRegionHierarchyResolver(
  context
) {
  const environment =
    resolveBirdRegionEnvironment(
      context
    );

  const regionRestrictionService =
    resolveBirdRegionRestrictionService(
      context
    );

  return Boolean(
    typeof environment?.resolveRegionHierarchyAtPoint ===
      "function" ||
    typeof regionRestrictionService?.resolveRegionHierarchyAtPoint ===
      "function" ||
    resolveBirdRegionRestrictionIndex(
      context
    )
  );
}

function resolveBirdRegionRestrictionIndex(
  context
) {
  const environment =
    resolveBirdRegionEnvironment(
      context
    );

  const regionRestrictionService =
    resolveBirdRegionRestrictionService(
      context
    );

  return environment?.getRegionRestrictionIndex?.() ??
    environment?.regionRestrictionIndex ??
    regionRestrictionService?.getRegionRestrictionIndex?.() ??
    regionRestrictionService?.regionRestrictionIndex ??
    context?.regionRestrictionIndex ??
    context?.frame?.regionRestrictionIndex ??
    context?.population?.regionRestrictionIndex ??
    context?.runtime?.populationRegionRestrictionIndex ??
    context?.runtime?.regionRestrictions?.index ??
    context?.runtime?.regionRestrictionIndex ??
    null;
}

function resolveBirdRegionEnvironment(
  context
) {
  return firstPlainBirdObjectCandidate(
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

function resolveBirdRegionRestrictionService(
  context
) {
  return firstPlainBirdObjectCandidate(
    context?.services?.regionRestrictions,
    context?.population?.services?.regionRestrictions,
    context?.frame?.services?.regionRestrictions,
    context?.runtime?.services?.regionRestrictions
  );
}

function firstPlainBirdObjectCandidate(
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
