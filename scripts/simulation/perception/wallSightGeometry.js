// Purpose: Own the existing exact wall/light sight intersection and tolerance contract.
// Caller-specific wall filtering, preparation and diagnostics remain with their callers.

export const OCCLUSION_EPSILON =
  0.000001;

export function lineSegmentsIntersect({
  ax,
  ay,
  bx,
  by,
  cx,
  cy,
  dx,
  dy
}) {
  const directionOne =
    segmentOrientation(
      ax,
      ay,
      bx,
      by,
      cx,
      cy
    );

  const directionTwo =
    segmentOrientation(
      ax,
      ay,
      bx,
      by,
      dx,
      dy
    );

  const directionThree =
    segmentOrientation(
      cx,
      cy,
      dx,
      dy,
      ax,
      ay
    );

  const directionFour =
    segmentOrientation(
      cx,
      cy,
      dx,
      dy,
      bx,
      by
    );

  if (
    directionOne ===
      0 &&
    isPointOnSegment(
      cx,
      cy,
      ax,
      ay,
      bx,
      by
    )
  ) {
    return true;
  }

  if (
    directionTwo ===
      0 &&
    isPointOnSegment(
      dx,
      dy,
      ax,
      ay,
      bx,
      by
    )
  ) {
    return true;
  }

  if (
    directionThree ===
      0 &&
    isPointOnSegment(
      ax,
      ay,
      cx,
      cy,
      dx,
      dy
    )
  ) {
    return true;
  }

  if (
    directionFour ===
      0 &&
    isPointOnSegment(
      bx,
      by,
      cx,
      cy,
      dx,
      dy
    )
  ) {
    return true;
  }

  return (
    directionOne !==
      directionTwo &&
    directionThree !==
      directionFour
  );
}

function segmentOrientation(
  ax,
  ay,
  bx,
  by,
  cx,
  cy
) {
  const value =
    (
      by -
      ay
    ) *
      (
        cx -
        bx
      ) -
    (
      bx -
      ax
    ) *
      (
        cy -
        by
      );

  if (
    Math.abs(
      value
    ) <=
      OCCLUSION_EPSILON
  ) {
    return 0;
  }

  return value >
    0
    ? 1
    : 2;
}

function isPointOnSegment(
  pointX,
  pointY,
  startX,
  startY,
  endX,
  endY
) {
  return (
    pointX <=
      Math.max(
        startX,
        endX
      ) +
        OCCLUSION_EPSILON &&
    pointX >=
      Math.min(
        startX,
        endX
      ) -
        OCCLUSION_EPSILON &&
    pointY <=
      Math.max(
        startY,
        endY
      ) +
        OCCLUSION_EPSILON &&
    pointY >=
      Math.min(
        startY,
        endY
      ) -
        OCCLUSION_EPSILON
  );
}
