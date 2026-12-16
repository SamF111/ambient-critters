// scripts/critters/species/bats/batAnimation.js

export const BAT_ANIMATION_FRAME_SETS =
  Object.freeze({
    GLIDE:
      "glide",

    FLAP:
      "flap",

    PERCH:
      "perch"
  });

export function ensureBatGlideAnimationState(
  critter,
  preset
) {
  if (
    isBatFlapAnimationPlaying(
      critter
    )
  ) {
    return;
  }

  setBatAnimationFrameSet(
    critter,
    preset,
    BAT_ANIMATION_FRAME_SETS.GLIDE,
    {
      startFrame:
        0
    }
  );
}

export function updateBatWingAnimation({
  critter,
  preset,
  movementResult,
  deltaMS
}) {
  if (
    !hasBatAnimationFrameSet(
      preset,
      BAT_ANIMATION_FRAME_SETS.FLAP
    ) ||
    isBatFlapAnimationPlaying(
      critter
    )
  ) {
    return false;
  }

  const deltaSeconds =
    deltaMS /
    1000;

  const turnIntensity =
    resolveBatGlideTurnIntensity(
      movementResult
    );

  const turnThreshold =
    resolveNonNegativeNumber(
      preset.glideTurnFlapThresholdRadians,
      0.08
    );

  let chancePerSecond =
    resolveNonNegativeNumber(
      preset.glideFlapChancePerSecond,
      0.45
    );

  if (
    turnIntensity >=
      turnThreshold
  ) {
    chancePerSecond +=
      resolveNonNegativeNumber(
        preset.glideTurnFlapChancePerSecond,
        2.8
      );
  }

  if (
    movementResult?.darting ===
      true
  ) {
    chancePerSecond +=
      resolveNonNegativeNumber(
        preset.glideDartFlapChancePerSecond,
        4
      );
  }

  if (
    shouldBeginTimedEvent(
      critter.random,
      chancePerSecond,
      deltaSeconds
    ) !==
      true
  ) {
    return false;
  }

  return setBatAnimationFrameSet(
    critter,
    preset,
    BAT_ANIMATION_FRAME_SETS.FLAP,
    {
      startFrame:
        0
    }
  );
}

export function setBatAnimationFrameSet(
  critter,
  preset,
  frameSetId,
  options = {}
) {
  if (
    !hasBatAnimationFrameSet(
      preset,
      frameSetId
    )
  ) {
    return false;
  }

  if (
    critter.activeFrameSetId ===
      frameSetId
  ) {
    return false;
  }

  critter.previousFrameSetId =
    critter.activeFrameSetId ??
    null;

  critter.activeFrameSetId =
    frameSetId;

  critter.resolvedFrameSetId =
    null;

  critter.frames =
    null;

  critter.animationElapsedMs =
    0;

  critter.animationFrame =
    Number.isInteger(
      options.startFrame
    )
      ? options.startFrame
      : 0;

  critter.displayedFrameIndex =
    critter.animationFrame;

  critter.animationFinished =
    false;

  critter.animationLoopCount =
    0;

  return true;
}

function resolveBatGlideTurnIntensity(
  movementResult
) {
  const headingOffset =
    Math.abs(
      resolveFiniteNumber(
        movementResult?.glideHeadingOffset,
        0
      )
    );

  const bankOffset =
    Math.abs(
      resolveFiniteNumber(
        movementResult?.glideBankOffset,
        0
      )
    );

  return Math.max(
    headingOffset,
    bankOffset
  );
}

function isBatFlapAnimationPlaying(
  critter
) {
  return (
    (
      critter.activeFrameSetId ===
        BAT_ANIMATION_FRAME_SETS.FLAP ||
      critter.animationFrameSetId ===
        BAT_ANIMATION_FRAME_SETS.FLAP
    ) &&
    critter.animationFinished !==
      true
  );
}

function hasBatAnimationFrameSet(
  preset,
  frameSetId
) {
  return Boolean(
    frameSetId &&
    preset?.animation?.frameSets &&
    Object.prototype.hasOwnProperty.call(
      preset.animation.frameSets,
      frameSetId
    )
  );
}

function shouldBeginTimedEvent(
  random,
  chancePerSecond,
  deltaSeconds
) {
  const chance =
    resolveNonNegativeNumber(
      chancePerSecond,
      0
    );

  if (
    typeof random !==
      "function" ||
    chance <=
      0 ||
    deltaSeconds <=
      0
  ) {
    return false;
  }

  return random() <
    clamp(
      chance *
        deltaSeconds,
      0,
      1
    );
}

function resolveFiniteNumber(
  value,
  fallback
) {
  const number =
    Number(
      value
    );

  return Number.isFinite(
    number
  )
    ? number
    : fallback;
}

function resolveNonNegativeNumber(
  value,
  fallback
) {
  const number =
    Number(
      value
    );

  return Number.isFinite(
    number
  ) &&
    number >=
      0
    ? number
    : fallback;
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
