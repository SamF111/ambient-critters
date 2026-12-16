// scripts/critters/species/bats/batRouteTargets.js

// Purpose: Represent bat destinations and progress through shared navigation routes.

const BAT_ROUTE_TARGET_KIND =
  "route";

export function createBatWallRouteDestination(
  target,
  purpose = "wall"
) {
  if (
    !target ||
    typeof target !==
      "object" ||
    target.kind !==
      "wall"
  ) {
    return null;
  }

  return Object.freeze({
    kind:
      "wall",
    purpose,
    wallId:
      target.wallId,
    target,
    x:
      target.x,
    y:
      target.y
  });
}

export function createBatRouteTarget({
  route,
  destination,
  waypointIndex = 0
}) {
  const directTarget =
    createBatTargetFromRouteDestination(
      destination
    );

  const waypoint =
    route?.waypoints?.[
      waypointIndex
    ];

  if (
    !directTarget ||
    !waypoint
  ) {
    return null;
  }

  return Object.freeze({
    kind:
      BAT_ROUTE_TARGET_KIND,
    routePurpose:
      destination.purpose ??
      destination.kind,
    destination,
    destinationKind:
      destination.kind,
    routeId:
      route.routeId,
    routeGoalX: route.goalX ?? destination.x,
    routeGoalY: route.goalY ?? destination.y,
    waypointIndex,
    waypoints:
      route.waypoints,
    x:
      waypoint.x,
    y:
      waypoint.y,
    finalX:
      directTarget.x,
    finalY:
      directTarget.y,
    preyKind:
      destination.kind ===
        "prey"
        ? destination.targetKind
        : null,
    preyCritterId:
      destination.kind ===
        "prey"
        ? destination.critterId
        : null,
    critterId:
      destination.kind ===
        "prey"
        ? destination.critterId
        : null,
    wallId:
      destination.kind ===
        "wall"
        ? destination.wallId
        : null
  });
}

export function createBatTargetFromRouteDestination(
  destination
) {
  if (
    !destination ||
    typeof destination !==
      "object"
  ) {
    return null;
  }

  if (
    destination.kind ===
      "prey"
  ) {
    return Object.freeze({
      kind:
        destination.targetKind,
      critterId:
        destination.critterId,
      x:
        destination.x,
      y:
        destination.y
    });
  }

  if (
    destination.kind ===
      "wall"
  ) {
    return destination.target ??
      Object.freeze({
        kind:
          "wall",
        wallId:
          destination.wallId,
        x:
          destination.x,
        y:
          destination.y
      });
  }

  return null;
}

export function createBatRouteDestinationId(
  destination
) {
  if (
    destination?.kind ===
      "prey"
  ) {
    return [
      "prey",
      destination.critterId
    ].join(
      "-"
    );
  }

  if (
    destination?.kind ===
      "wall"
  ) {
    return [
      destination.purpose ??
        "wall",
      destination.wallId ??
        "target"
    ].join(
      "-"
    );
  }

  return "target";
}

export function isBatRouteTarget(
  target
) {
  return Boolean(
    target &&
    typeof target ===
      "object" &&
    target.kind ===
      BAT_ROUTE_TARGET_KIND
  );
}
