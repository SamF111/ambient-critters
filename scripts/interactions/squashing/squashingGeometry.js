// scripts/interactions/squashing/squashingGeometry.js

import {
  SEGMENT_EPSILON,
  SQUASH_COLLISION_PADDING_PX
} from "./squashingConstants.js";

import {
  clampFiniteNumber,
  resolveFiniteNumber
} from "./squashingValueUtils.js";

/**
 * Resolve start, end, and swept contact for one token movement segment.
 *
 * @param {object} options - Collision values.
 * @returns {{
 *   startInside: boolean,
 *   endInside: boolean,
 *   intersects: boolean
 * }} Contact state.
 */
export function resolveSweptTokenCritterContact({
  movementSnapshot,
  critter,
  startX,
  startY,
  endX,
  endY
}) {
  const collisionBox =
    createCritterCollisionBox(
      movementSnapshot,
      critter
    );

  return {
    startInside:
      isPointInsideAxisAlignedBox({
        x:
          startX,

        y:
          startY,

        ...collisionBox
      }),

    endInside:
      isPointInsideAxisAlignedBox({
        x:
          endX,

        y:
          endY,

        ...collisionBox
      }),

    intersects:
      segmentIntersectsAxisAlignedBox({
        startX,
        startY,
        endX,
        endY,
        ...collisionBox
      })
  };
}

/**
 * Create the token-expanded collision box around one rendered critter sprite.
 *
 * The rendered sprite already contains the species scale and active Scene
 * multiplier. Its current rotation and anchor are included when calculating
 * an axis-aligned world-space bounding box.
 *
 * @param {object} movementSnapshot - Token size information.
 * @param {object} critter - Local critter state.
 * @returns {object} Token-expanded axis-aligned collision box.
 */
export function createCritterCollisionBox(
  movementSnapshot,
  critter
) {
  const critterBounds =
    resolveRenderedCritterBounds(
      critter
    );

  return {
    minimumX:
      critterBounds.minimumX -
      movementSnapshot.halfWidth -
      SQUASH_COLLISION_PADDING_PX,

    maximumX:
      critterBounds.maximumX +
      movementSnapshot.halfWidth +
      SQUASH_COLLISION_PADDING_PX,

    minimumY:
      critterBounds.minimumY -
      movementSnapshot.halfHeight -
      SQUASH_COLLISION_PADDING_PX,

    maximumY:
      critterBounds.maximumY +
      movementSnapshot.halfHeight +
      SQUASH_COLLISION_PADDING_PX
  };
}

/**
 * Resolve the current scaled and rotated world-space AABB of one critter
 * sprite.
 *
 * PIXI.getBounds() is avoided because its coordinate space may include
 * Foundry's camera transform. The calculation uses sprite position, rendered
 * dimensions, anchor, and rotation directly in the critter container's world
 * space.
 *
 * @param {object} critter - Local critter state.
 * @returns {object} Current axis-aligned bounds.
 */
export function resolveRenderedCritterBounds(
  critter
) {
  const sprite =
    critter?.sprite;

  const positionX =
    resolveFiniteNumber(
      sprite?.position?.x ??
      sprite?.x ??
      critter?.x,
      0
    );

  const positionY =
    resolveFiniteNumber(
      sprite?.position?.y ??
      sprite?.y ??
      critter?.y,
      0
    );

  const renderedWidth =
    resolveRenderedSpriteDimension({
      directDimension:
        sprite?.width,

      textureDimension:
        sprite?.texture?.orig?.width ??
        sprite?.texture?.frame?.width ??
        sprite?.texture?.width,

      scale:
        sprite?.scale?.x
    });

  const renderedHeight =
    resolveRenderedSpriteDimension({
      directDimension:
        sprite?.height,

      textureDimension:
        sprite?.texture?.orig?.height ??
        sprite?.texture?.frame?.height ??
        sprite?.texture?.height,

      scale:
        sprite?.scale?.y
    });

  if (
    renderedWidth <=
      0 ||
    renderedHeight <=
      0
  ) {
    return {
      minimumX:
        positionX,

      maximumX:
        positionX,

      minimumY:
        positionY,

      maximumY:
        positionY
    };
  }

  const anchorX =
    clampFiniteNumber(
      sprite?.anchor?.x,
      0,
      1,
      0.5
    );

  const anchorY =
    clampFiniteNumber(
      sprite?.anchor?.y,
      0,
      1,
      0.5
    );

  const rotation =
    resolveFiniteNumber(
      sprite?.rotation,
      0
    );

  const cosine =
    Math.cos(
      rotation
    );

  const sine =
    Math.sin(
      rotation
    );

  const left =
    -anchorX *
    renderedWidth;

  const right =
    (
      1 -
      anchorX
    ) *
    renderedWidth;

  const top =
    -anchorY *
    renderedHeight;

  const bottom =
    (
      1 -
      anchorY
    ) *
    renderedHeight;

  const corners = [
    [left, top],
    [right, top],
    [right, bottom],
    [left, bottom]
  ];

  let minimumX =
    Number.POSITIVE_INFINITY;

  let maximumX =
    Number.NEGATIVE_INFINITY;

  let minimumY =
    Number.POSITIVE_INFINITY;

  let maximumY =
    Number.NEGATIVE_INFINITY;

  for (
    const [
      localX,
      localY
    ] of
    corners
  ) {
    const worldX =
      positionX +
      (
        localX *
        cosine
      ) -
      (
        localY *
        sine
      );

    const worldY =
      positionY +
      (
        localX *
        sine
      ) +
      (
        localY *
        cosine
      );

    minimumX =
      Math.min(
        minimumX,
        worldX
      );

    maximumX =
      Math.max(
        maximumX,
        worldX
      );

    minimumY =
      Math.min(
        minimumY,
        worldY
      );

    maximumY =
      Math.max(
        maximumY,
        worldY
      );
  }

  return {
    minimumX,
    maximumX,
    minimumY,
    maximumY
  };
}

/**
 * Resolve one rendered sprite dimension.
 *
 * PIXI Sprite.width and Sprite.height already include current scale and are
 * preferred. Texture dimensions multiplied by axis scale are retained as a
 * compatibility fallback.
 *
 * @param {object} options - Dimension values.
 * @returns {number} Positive rendered dimension or zero.
 */
export function resolveRenderedSpriteDimension({
  directDimension,
  textureDimension,
  scale
}) {
  const directValue =
    Math.abs(
      Number(
        directDimension
      )
    );

  if (
    Number.isFinite(
      directValue
    ) &&
    directValue >
      0
  ) {
    return directValue;
  }

  const textureValue =
    Math.abs(
      Number(
        textureDimension
      )
    );

  const scaleValue =
    Math.abs(
      Number(
        scale
      )
    );

  if (
    !Number.isFinite(
      textureValue
    ) ||
    textureValue <=
      0 ||
    !Number.isFinite(
      scaleValue
    ) ||
    scaleValue <=
      0
  ) {
    return 0;
  }

  return textureValue *
    scaleValue;
}

/**
 * Determine whether one point lies inside an axis-aligned collision box.
 *
 * @param {object} values - Point and box values.
 * @returns {boolean} True when the point is inside or on the box boundary.
 */
export function isPointInsideAxisAlignedBox({
  x,
  y,
  minimumX,
  maximumX,
  minimumY,
  maximumY
}) {
  return (
    x >= minimumX &&
    x <= maximumX &&
    y >= minimumY &&
    y <= maximumY
  );
}

/**
 * Test a line segment against an axis-aligned rectangle using slab clipping.
 *
 * @param {object} values - Segment and rectangle coordinates.
 * @returns {boolean} True when the segment intersects the rectangle.
 */
export function segmentIntersectsAxisAlignedBox({
  startX,
  startY,
  endX,
  endY,
  minimumX,
  maximumX,
  minimumY,
  maximumY
}) {
  let minimumTime = 0;
  let maximumTime = 1;

  const horizontalResult = constrainSegmentAxis({
    start: startX,
    delta: endX - startX,
    minimum: minimumX,
    maximum: maximumX,
    minimumTime,
    maximumTime
  });

  if (!horizontalResult) return false;

  minimumTime = horizontalResult.minimumTime;
  maximumTime = horizontalResult.maximumTime;

  const verticalResult = constrainSegmentAxis({
    start: startY,
    delta: endY - startY,
    minimum: minimumY,
    maximum: maximumY,
    minimumTime,
    maximumTime
  });

  return Boolean(verticalResult);
}

/**
 * Restrict the segment intersection interval for one coordinate axis.
 *
 * @param {object} values - Axis values.
 * @returns {object|null} Updated interval, or null when no intersection exists.
 */
export function constrainSegmentAxis({
  start,
  delta,
  minimum,
  maximum,
  minimumTime,
  maximumTime
}) {
  if (Math.abs(delta) <= SEGMENT_EPSILON) {
    if (start < minimum || start > maximum) return null;

    return { minimumTime, maximumTime };
  }

  const inverseDelta = 1 / delta;
  let entryTime = (minimum - start) * inverseDelta;
  let exitTime = (maximum - start) * inverseDelta;

  if (entryTime > exitTime) {
    const temporaryValue = entryTime;
    entryTime = exitTime;
    exitTime = temporaryValue;
  }

  const constrainedMinimumTime = Math.max(minimumTime, entryTime);
  const constrainedMaximumTime = Math.min(maximumTime, exitTime);

  if (constrainedMinimumTime > constrainedMaximumTime) return null;

  return {
    minimumTime: constrainedMinimumTime,
    maximumTime: constrainedMaximumTime
  };
}

