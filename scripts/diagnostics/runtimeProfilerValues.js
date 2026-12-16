// Purpose: Normalize profiler inputs, timer access, filenames and immutable diagnostic values.

import {
  RUNTIME_PROFILER_MOVEMENT_PHASES,
  RUNTIME_PROFILER_RENDER_TEXTURE_MODES,
  RUNTIME_PROFILER_RENDER_VISION_MODES,
  RUNTIME_PROFILER_RENDER_ANIMATION_MODES,
  RUNTIME_PROFILER_MOVEMENT_SCHEDULE_MODES
} from "./runtimeProfilerConstants.js";

export function normaliseProfilerSpeciesPhaseName(
  value
) {
  const phaseName =
    normaliseOptionalString(
      value
    );

  if (
    !phaseName ||
    phaseName ===
      "__proto__" ||
    phaseName ===
      "constructor" ||
    phaseName ===
      "prototype"
  ) {
    return null;
  }

  return phaseName.slice(
    0,
    80
  );
}

export function normaliseProfilerMovementPhaseName(
  value
) {
  return RUNTIME_PROFILER_MOVEMENT_PHASES.includes(
    value
  )
    ? value
    : null;
}

export function normaliseRuntimeProfilerRenderTextureMode(
  value
) {
  if (
    value ===
      undefined ||
    value ===
      null
  ) {
    return RUNTIME_PROFILER_RENDER_TEXTURE_MODES.NORMAL;
  }

  if (
    value ===
      RUNTIME_PROFILER_RENDER_TEXTURE_MODES.NORMAL ||
    value ===
      RUNTIME_PROFILER_RENDER_TEXTURE_MODES.HOLD_TEXTURE
  ) {
    return value;
  }

  throw new RangeError(
    `Ambient Critters | renderTextureMode must be "${RUNTIME_PROFILER_RENDER_TEXTURE_MODES.NORMAL}" or "${RUNTIME_PROFILER_RENDER_TEXTURE_MODES.HOLD_TEXTURE}".`
  );
}

export function normaliseRuntimeProfilerRenderVisionMode(
  value
) {
  if (
    value ===
      undefined ||
    value ===
      null
  ) {
    return RUNTIME_PROFILER_RENDER_VISION_MODES.NORMAL;
  }

  if (
    value ===
      RUNTIME_PROFILER_RENDER_VISION_MODES.NORMAL ||
    value ===
      RUNTIME_PROFILER_RENDER_VISION_MODES.HOLD_VISION_SET
  ) {
    return value;
  }

  throw new RangeError(
    `Ambient Critters | renderVisionMode must be "${RUNTIME_PROFILER_RENDER_VISION_MODES.NORMAL}" or "${RUNTIME_PROFILER_RENDER_VISION_MODES.HOLD_VISION_SET}".`
  );
}

export function normaliseRuntimeProfilerRenderAnimationMode(
  value
) {
  if (
    value ===
      undefined ||
    value ===
      null
  ) {
    return RUNTIME_PROFILER_RENDER_ANIMATION_MODES.NORMAL;
  }

  if (
    value ===
      RUNTIME_PROFILER_RENDER_ANIMATION_MODES.NORMAL ||
    value ===
      RUNTIME_PROFILER_RENDER_ANIMATION_MODES.HOLD_ANIMATION_STATE
  ) {
    return value;
  }

  throw new RangeError(
    `Ambient Critters | renderAnimationMode must be "${RUNTIME_PROFILER_RENDER_ANIMATION_MODES.NORMAL}" or "${RUNTIME_PROFILER_RENDER_ANIMATION_MODES.HOLD_ANIMATION_STATE}".`
  );
}

export function normaliseProfilerMovementScheduleMode(
  value
) {
  return RUNTIME_PROFILER_MOVEMENT_SCHEDULE_MODES.includes(
    value
  )
    ? value
    : "foreground";
}

export function normaliseProfilerGroupingKey(
  value,
  fallback
) {
  return normaliseOptionalString(
    value
  ) ??
    fallback;
}

/** @returns {number} Monotonic timer when available. */
export function readRuntimeProfilerTime() {
  const now =
    globalThis.performance?.now;

  if (
    typeof now ===
      "function"
  ) {
    return now.call(
      globalThis.performance
    );
  }

  return Date.now();
}

export function emitRuntimeProfilerMeasure({
  name,
  startedAt,
  durationMs
}) {
  const performanceReference =
    globalThis.performance;

  if (
    typeof performanceReference?.measure !==
      "function" ||
    !Number.isFinite(
      Number(
        startedAt
      )
    )
  ) {
    return;
  }

  try {
    performanceReference.measure(
      name,
      {
        start:
          Number(
            startedAt
          ),
        duration:
          normaliseNonNegativeNumber(
            durationMs
          )
      }
    );
  } catch (_error) {
    // User Timing support is optional and must never interrupt animation.
  }
}

export function normaliseProfilerFilename(
  value,
  startedAt
) {
  const explicit =
    normaliseOptionalString(
      value
    );

  if (explicit) {
    return explicit.endsWith(
      ".json"
    )
      ? explicit
      : `${explicit}.json`;
  }

  const timestamp =
    new Date(
      Number.isFinite(
        Number(
          startedAt
        )
      )
        ? Number(
            startedAt
          )
        : Date.now()
    )
      .toISOString()
      .replace(
        /[:.]/gu,
        "-"
      );

  return `ambient-critters-profile-${timestamp}.json`;
}

export function normaliseProfilerStopReason(
  value
) {
  return normaliseOptionalString(
    value
  ) ??
    "manual";
}

export function normaliseProfilerTimestamp(
  value
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  )
    ? numericValue
    : Date.now();
}

export function normaliseBoundedInteger(
  value,
  fallback,
  minimum,
  maximum
) {
  const numericValue =
    Number(
      value
    );

  const integerValue =
    Number.isFinite(
      numericValue
    )
      ? Math.round(
          numericValue
        )
      : fallback;

  return Math.max(
    minimum,
    Math.min(
      maximum,
      integerValue
    )
  );
}

export function normaliseNonNegativeInteger(
  value
) {
  const numericValue =
    Number(
      value
    );

  return Number.isInteger(
    numericValue
  ) &&
    numericValue >=
      0
    ? numericValue
    : 0;
}

export function normaliseNonNegativeNumber(
  value
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  ) &&
    numericValue >=
      0
    ? numericValue
    : 0;
}

export function normaliseOptionalString(
  value
) {
  if (
    typeof value !==
      "string"
  ) {
    return null;
  }

  const trimmed =
    value.trim();

  return trimmed.length >
    0
    ? trimmed
    : null;
}

export function deepFreezeProfilerValue(
  value
) {
  if (
    value ===
      null ||
    typeof value !==
      "object" ||
    Object.isFrozen(
      value
    )
  ) {
    return value;
  }

  for (const entry of Object.values(
    value
  )) {
    deepFreezeProfilerValue(
      entry
    );
  }

  return Object.freeze(
    value
  );
}
