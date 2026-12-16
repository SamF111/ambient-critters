// scripts/critters/species/bats/batSceneTargets.js

export function createOffscreenGlideTarget({
  critter,
  preset,
  sceneRect
}) {
  const sideIndex =
    Math.floor(
      clamp(
        critter.random(),
        0,
        0.999999999
      ) *
      4
    );

  const distance =
    randomRangeFromTuple(
      critter.random,
      preset.offscreenGlideDistanceRangePx,
      [120, 420]
    );

  switch (sideIndex) {
    case 0:
      return Object.freeze({
        kind:
          "offscreen",
        x:
          randomRange(
            critter.random,
            sceneRect.left,
            sceneRect.right
          ),
        y:
          sceneRect.top -
          distance
      });

    case 1:
      return Object.freeze({
        kind:
          "offscreen",
        x:
          sceneRect.right +
          distance,
        y:
          randomRange(
            critter.random,
            sceneRect.top,
            sceneRect.bottom
          )
      });

    case 2:
      return Object.freeze({
        kind:
          "offscreen",
        x:
          randomRange(
            critter.random,
            sceneRect.left,
            sceneRect.right
          ),
        y:
          sceneRect.bottom +
          distance
      });

    default:
      return Object.freeze({
        kind:
          "offscreen",
        x:
          sceneRect.left -
          distance,
        y:
          randomRange(
            critter.random,
            sceneRect.top,
            sceneRect.bottom
          )
      });
  }
}

export function createNoPerchOffscreenExitTarget({
  critter,
  preset,
  sceneRect
}) {
  if (!sceneRect) {
    return null;
  }

  const target =
    createOffscreenGlideTarget({
      critter,
      preset,
      sceneRect
    });

  return target
    ? Object.freeze({
        ...target,
        noPerchExit:
          true
      })
    : null;
}

export function createFallbackSceneTarget({
  critter,
  sceneRect
}) {
  return Object.freeze({
    kind:
      "scene",
    x:
      randomRange(
        critter.random,
        sceneRect.left,
        sceneRect.right
      ),
    y:
      randomRange(
        critter.random,
        sceneRect.top,
        sceneRect.bottom
      )
  });
}

export function applyBatSceneVisibility({
  critter,
  sceneRect
}) {
  const offscreen =
    isPointOutsideSceneRectangle(
      critter,
      sceneRect
    );

  if (offscreen) {
    if (
      critter.batOffscreen !==
        true
    ) {
      critter.batOffscreenPreviousVisible =
        critter.visible;

      critter.batOffscreenPreviousRenderable =
        critter.renderable;
    }

    critter.batOffscreen =
      true;

    critter.visible =
      false;

    critter.renderable =
      false;

    if (
      critter.sprite &&
      typeof critter.sprite ===
        "object"
    ) {
      critter.sprite.visible =
        false;
    }

    return true;
  }

  if (
    critter.batOffscreen ===
      true &&
    critter.hidden !==
      true
  ) {
    critter.visible =
      critter.batOffscreenPreviousVisible !==
      false;

    critter.renderable =
      critter.batOffscreenPreviousRenderable !==
      false;
  }

  critter.batOffscreen =
    false;

  critter.batOffscreenPreviousVisible =
    null;

  critter.batOffscreenPreviousRenderable =
    null;

  return false;
}

export function isBatOffscreenTarget(
  target
) {
  return Boolean(
    target &&
    typeof target ===
      "object" &&
    target.kind ===
      "offscreen"
  );
}

export function isNoPerchOffscreenExitTarget(
  target
) {
  return Boolean(
    isBatOffscreenTarget(
      target
    ) &&
    target.noPerchExit ===
      true
  );
}

export function isSyntheticSceneBoundaryPerchTarget(
  target
) {
  if (
    !target ||
    typeof target !==
      "object"
  ) {
    return false;
  }

  if (
    target.sceneBoundary ===
      true ||
    target.syntheticBoundary ===
      true
  ) {
    return true;
  }

  return [
    "scene-top",
    "scene-right",
    "scene-bottom",
    "scene-left"
  ].includes(
    target.wallId
  );
}

function isPointOutsideSceneRectangle(
  point,
  sceneRect
) {
  const rectangle =
    normaliseSceneRectangleOrNull(
      sceneRect
    );

  if (!rectangle) {
    return false;
  }

  return (
    Number(
      point?.x
    ) <
      rectangle.left ||
    Number(
      point?.x
    ) >
      rectangle.right ||
    Number(
      point?.y
    ) <
      rectangle.top ||
    Number(
      point?.y
    ) >
      rectangle.bottom
  );
}

function normaliseSceneRectangleOrNull(
  sceneRect
) {
  if (
    !sceneRect ||
    typeof sceneRect !==
      "object"
  ) {
    return null;
  }

  const left =
    normaliseFiniteNumberOrNull(
      sceneRect.left ??
        sceneRect.x
    );

  const top =
    normaliseFiniteNumberOrNull(
      sceneRect.top ??
        sceneRect.y
    );

  const right =
    normaliseFiniteNumberOrNull(
      sceneRect.right ??
        (
          left !==
            null
            ? left +
              Number(
                sceneRect.width
              )
            : null
        )
    );

  const bottom =
    normaliseFiniteNumberOrNull(
      sceneRect.bottom ??
        (
          top !==
            null
            ? top +
              Number(
                sceneRect.height
              )
            : null
        )
    );

  if (
    left ===
      null ||
    top ===
      null ||
    right ===
      null ||
    bottom ===
      null ||
    right <=
      left ||
    bottom <=
      top
  ) {
    return null;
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

function normaliseFiniteNumberOrNull(
  value
) {
  const number =
    Number(
      value
    );

  return Number.isFinite(
    number
  )
    ? number
    : null;
}

function randomRangeFromTuple(
  random,
  range,
  fallback
) {
  const candidate =
    Array.isArray(
      range
    ) &&
    range.length ===
      2
      ? range
      : fallback;

  return randomRange(
    random,
    Number(
      candidate[0]
    ),
    Number(
      candidate[1]
    )
  );
}

function randomRange(
  random,
  minimum,
  maximum
) {
  const safeMinimum =
    Number.isFinite(
      minimum
    )
      ? minimum
      : 0;

  const safeMaximum =
    Number.isFinite(
      maximum
    )
      ? maximum
      : safeMinimum;

  const unit =
    typeof random ===
      "function"
      ? random()
      : Math.random();

  return safeMinimum +
    (
      safeMaximum -
      safeMinimum
    ) *
    clamp(
      unit,
      0,
      0.999999999
    );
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
