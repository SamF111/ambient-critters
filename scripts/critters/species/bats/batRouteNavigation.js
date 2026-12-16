// scripts/critters/species/bats/batRouteNavigation.js
import {getRuntimeNavigationGraph} from "../../../runtime/walls/navigationGraphRuntime.js";
import {requestRuntimeNavigationRoute, cancelRuntimeNavigationRoute} from "../../../runtime/walls/navigationRouteRuntime.js";

// Purpose: Adapt bat wall policy and destinations to the shared route planner.

import {
  findNavigationRoute,
  isNavigationSegmentClear
} from "../../../spatial/navigationRoutePlanner.js";

import {
  resolveBatBlockingWallSegments
} from "./batWallSegments.js";

import {
  createBatRouteDestinationId,
  createBatTargetFromRouteDestination
} from "./batRouteTargets.js";

export function isBatDirectPathClear({
  context,
  wallSegments,
  startX,
  startY,
  endX,
  endY
}) {
  return isNavigationSegmentClear({
    startX,
    startY,
    endX,
    endY,
    wallSegments:
      resolveBatBlockingWallSegments(
        context,
        wallSegments
      )
  });
}

export function isBatRouteWaypointUsable({
  context,
  wallSegments,
  startX,
  startY,
  waypoint
}) {
  if (
    !waypoint ||
    !Number.isFinite(
      waypoint.x
    ) ||
    !Number.isFinite(
      waypoint.y
    )
  ) {
    return false;
  }

  return isBatDirectPathClear({
    context,
    wallSegments,
    startX,
    startY,
    endX:
      waypoint.x,
    endY:
      waypoint.y
  });
}

export function findBatNavigationRoute({
  critter,
  preset,
  context,
  sceneRect,
  wallSegments,
  destination,
  bypassCache = false
}) {
  const directTarget =
    createBatTargetFromRouteDestination(
      destination
    );

  if (!directTarget) {
    return null;
  }

  const blockingWallSegments =
    resolveBatBlockingWallSegments(
      context,
      wallSegments
    );

  if (
    blockingWallSegments.length ===
      0
  ) {
    return null;
  }

  const graph=getRuntimeNavigationGraph(context);
  const options={
    graph,
    bypassCache,
    start:
      critter,
    goal:
      directTarget,
    sceneRect,
    wallSegments:
      blockingWallSegments,
    cache:
      resolveBatNavigationRouteCache(
        context
      ),
    config:
      resolveBatNavigationRouteConfig(
        preset
      ),
    routeIdPrefix:
      "bat",
    routeIdSubject:
      createBatRouteDestinationId(
        destination
      )
  };
  if (!graph) return findNavigationRoute(options);
  const result=requestRuntimeNavigationRoute(context.runtime,critter,options);
  return result.status==='ready' ? result.route : result.status==='pending' ? result : null;
}

export function cancelBatNavigationRoute(context,critter) {
  cancelRuntimeNavigationRoute(context.runtime,critter);
}

function resolveBatNavigationRouteConfig(
  preset
) {
  return Object.freeze({
    gridSizePx:
      preset.navigationRouteGridSizePx,
    maximumExpansions:
      preset.navigationRouteMaximumExpansions,
    maximumVisibilityPoints:
      preset.navigationRouteMaximumVisibilityPoints,
    maximumWaypoints:
      preset.navigationRouteMaximumWaypoints,
    portalMaximumGapPx:
      preset.navigationRoutePortalMaximumGapPx
  });
}

function resolveBatNavigationRouteCache(
  context
) {
  const candidates = [
    context.navigationRouteCache,
    context.runtime
      ?.navigationRouteCache,
    context.runtime
      ?.batNavigationRouteCache
  ];

  for (
    const candidate of
    candidates
  ) {
    if (
      candidate instanceof
      Map
    ) {
      return candidate;
    }

    if (
      isMutablePlainObject(
        candidate
      )
    ) {
      return candidate;
    }
  }

  if (
    context.runtime &&
    typeof context.runtime ===
      "object" &&
    !Object.isFrozen(
      context.runtime
    )
  ) {
    const cache =
      new Map();

    context.runtime.navigationRouteCache =
      cache;

    return cache;
  }

  return null;
}

function isMutablePlainObject(
  value
) {
  return Boolean(
    value &&
    typeof value ===
      "object" &&
    !Array.isArray(
      value
    ) &&
    Object.getPrototypeOf(
      value
    ) ===
      Object.prototype &&
    !Object.isFrozen(
      value
    )
  );
}
